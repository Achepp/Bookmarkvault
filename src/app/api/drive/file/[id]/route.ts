import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { fetchDriveFileStream, getValidDriveToken } from "@/lib/google/drive";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const download = searchParams.get("download") === "1";

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: bookmark } = await supabase
    .from("bookmarks")
    .select("id, user_id, drive_file_id, drive_web_view_link, original_filename, mime_type")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!bookmark || !bookmark.drive_file_id) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  if (
    bookmark.mime_type?.startsWith("application/vnd.google-apps.") &&
    bookmark.drive_web_view_link
  ) {
    return NextResponse.redirect(bookmark.drive_web_view_link);
  }

  try {
    const accessToken = await getValidDriveToken(user.id);
    const upstream = await fetchDriveFileStream(accessToken, bookmark.drive_file_id);

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "Unable to read file from Google Drive." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const safeFileName = (bookmark.original_filename || "bookmark-file").replace(/["\r\n]/g, "_");
    const headers = new Headers();
    headers.set(
      "Content-Type",
      bookmark.mime_type || upstream.headers.get("content-type") || "application/octet-stream"
    );
    headers.set(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${safeFileName}"`
    );
    headers.set("Cache-Control", "private, max-age=300");

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Drive access error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
