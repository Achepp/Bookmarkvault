import type { Bookmark } from "@/types/bookmark";

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function shareBookmarkAsset(
  bookmark: Bookmark,
  assetUrl?: string | null
): Promise<"shared" | "copied" | "cancelled"> {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const fallbackUrl =
    bookmark.drive_web_view_link || `${origin}/bookmarks/${bookmark.id}`;

  const targetAssetUrl =
    assetUrl ||
    (bookmark.drive_file_id ? `/api/drive/file/${bookmark.id}` : null);

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const isGoogleWorkspaceNative = bookmark.mime_type?.startsWith(
      "application/vnd.google-apps."
    );

    if (
      targetAssetUrl &&
      !isGoogleWorkspaceNative &&
      typeof navigator.canShare === "function"
    ) {
      try {
        const res = await fetch(targetAssetUrl);
        if (res.ok) {
          const blob = await res.blob();
          const fileName =
            bookmark.original_filename || bookmark.title || "bookmark-file";
          const file = new File([blob], fileName, {
            type: blob.type || bookmark.mime_type || "application/octet-stream",
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: bookmark.title,
              files: [file],
            });
            return "shared";
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return "cancelled";
        }
        // Fall through to URL share if file blob sharing fails
      }
    }

    try {
      await navigator.share({
        title: bookmark.title,
        url: fallbackUrl,
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  await copyTextToClipboard(fallbackUrl);
  return "copied";
}
