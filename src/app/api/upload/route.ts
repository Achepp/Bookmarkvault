import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { BOOKMARK_SELECT, mapBookmarkRow, syncBookmarkTags } from "@/lib/supabase/bookmark-queries";
import { validateUploadPayload } from "@/lib/security/mime-validator";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  ensureVaultFolders,
  getConfiguredDriveRootFolderId,
  getValidDriveToken,
  uploadFileToDrive,
} from "@/lib/google/drive";
import { recordAuditEvent } from "@/lib/analytics/audit";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`upload:${user.id}`, { limit: 15, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit reached. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const file = formData.get("file");
  const kindRaw = String(formData.get("type") || "file");
  const kind: "image" | "file" = kindRaw === "image" ? "image" : "file";
  const titleRaw = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim() || null;
  const notes = String(formData.get("notes") || "").trim() || null;
  const folderIdRaw = String(formData.get("folderId") || "").trim();
  const folderId = folderIdRaw || null;
  const isFavorite = String(formData.get("isFavorite") || "false") === "true";
  const tagsRaw = String(formData.get("tags") || "");
  const tagList = tagsRaw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const idempotencyKey =
    String(formData.get("idempotencyKey") || "").trim() || crypto.randomUUID();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please attach a file to upload." }, { status: 400 });
  }

  // Deduplication / idempotency check
  const { data: existingJob } = await supabase
    .from("upload_jobs")
    .select("id, bookmark_id, status")
    .eq("user_id", user.id)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existingJob && existingJob.status === "saved") {
    const { data: existingBookmark } = await supabase
      .from("bookmarks")
      .select(BOOKMARK_SELECT)
      .eq("id", existingJob.bookmark_id)
      .single();
    return NextResponse.json({
      bookmark: existingBookmark ? mapBookmarkRow(existingBookmark as never) : null,
      deduplicated: true,
    });
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const validation = validateUploadPayload({
    kind,
    buffer,
    declaredMime: file.type || "application/octet-stream",
    fileName: file.name || "upload.bin",
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const title = titleRaw || file.name || "Untitled item";

  // 1. Create Draft Bookmark so metadata is never lost even if Drive upload fails (PRD 5.10 / 12)
  const { data: draftBookmark, error: insertError } = await supabase
    .from("bookmarks")
    .insert({
      user_id: user.id,
      folder_id: folderId,
      type: kind,
      title,
      description,
      notes,
      original_filename: file.name,
      mime_type: validation.mimeType,
      file_size: buffer.byteLength,
      upload_status: "uploading",
      is_favorite: isFavorite,
    })
    .select("id")
    .single();

  if (insertError || !draftBookmark) {
    return NextResponse.json(
      { error: insertError?.message || "Failed to initialize bookmark record." },
      { status: 500 }
    );
  }

  if (tagList.length > 0) {
    await syncBookmarkTags(supabase, user.id, draftBookmark.id, tagList);
  }

  const { data: jobRow } = await supabase
    .from("upload_jobs")
    .insert({
      user_id: user.id,
      bookmark_id: draftBookmark.id,
      idempotency_key: idempotencyKey,
      status: "uploading",
      retry_count: 0,
    })
    .select("id")
    .single();

  await recordAuditEvent(user.id, "upload_started", { type: kind });

  try {
    const accessToken = await getValidDriveToken(user.id);
    const { data: conn } = await supabase
      .from("drive_connections")
      .select("root_folder_id, images_folder_id, files_folder_id")
      .eq("user_id", user.id)
      .maybeSingle();

    const configuredRootId = getConfiguredDriveRootFolderId();
    const rootMismatch = Boolean(
      configuredRootId && conn?.root_folder_id !== configuredRootId
    );

    let targetParentId =
      kind === "image" ? conn?.images_folder_id : conn?.files_folder_id;

    if (!targetParentId || rootMismatch) {
      const ensured = await ensureVaultFolders(accessToken);
      targetParentId = kind === "image" ? ensured.imagesFolderId : ensured.filesFolderId;
      await supabase
        .from("drive_connections")
        .update({
          root_folder_id: ensured.rootFolderId,
          images_folder_id: ensured.imagesFolderId,
          files_folder_id: ensured.filesFolderId,
          other_folder_id: ensured.otherFolderId,
        })
        .eq("user_id", user.id);
    }

    const uploaded = await uploadFileToDrive(accessToken, {
      buffer,
      fileName: file.name,
      mimeType: validation.mimeType,
      parentFolderId: targetParentId,
    });

    await supabase
      .from("bookmarks")
      .update({
        drive_file_id: uploaded.id,
        drive_web_view_link: uploaded.webViewLink,
        thumbnail_reference:
          kind === "image" ? `/api/drive/file/${draftBookmark.id}` : null,
        upload_status: "saved",
      })
      .eq("id", draftBookmark.id);

    if (jobRow) {
      await supabase
        .from("upload_jobs")
        .update({ status: "saved", error_code: null, error_message: null })
        .eq("id", jobRow.id);
    }

    await recordAuditEvent(user.id, "upload_completed", { type: kind });
    await recordAuditEvent(user.id, "bookmark_created", { type: kind });

    const { data: fullRow } = await supabase
      .from("bookmarks")
      .select(BOOKMARK_SELECT)
      .eq("id", draftBookmark.id)
      .single();

    return NextResponse.json(
      { bookmark: fullRow ? mapBookmarkRow(fullRow as never) : null },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Upload to Google Drive failed.";

    await supabase
      .from("bookmarks")
      .update({ upload_status: "failed" })
      .eq("id", draftBookmark.id);

    if (jobRow) {
      await supabase
        .from("upload_jobs")
        .update({
          status: "failed",
          error_code: "DRIVE_UPLOAD_ERROR",
          error_message: message,
        })
        .eq("id", jobRow.id);
    }

    await recordAuditEvent(user.id, "upload_failed", { error_category: "drive_upload" });

    const { data: failedRow } = await supabase
      .from("bookmarks")
      .select(BOOKMARK_SELECT)
      .eq("id", draftBookmark.id)
      .single();

    return NextResponse.json(
      {
        error: message,
        bookmark: failedRow ? mapBookmarkRow(failedRow as never) : null,
      },
      { status: 502 }
    );
  }
}
