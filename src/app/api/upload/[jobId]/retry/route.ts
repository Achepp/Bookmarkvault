import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { BOOKMARK_SELECT, mapBookmarkRow } from "@/lib/supabase/bookmark-queries";
import { validateUploadPayload } from "@/lib/security/mime-validator";
import {
  ensureVaultFolders,
  getValidDriveToken,
  uploadFileToDrive,
} from "@/lib/google/drive";
import { recordAuditEvent } from "@/lib/analytics/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const { jobId } = await context.params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: job } = await supabase
    .from("upload_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!job) {
    return NextResponse.json({ error: "Upload job not found." }, { status: 404 });
  }

  const { data: bookmark } = await supabase
    .from("bookmarks")
    .select("*")
    .eq("id", job.bookmark_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!bookmark) {
    return NextResponse.json({ error: "Associated bookmark not found." }, { status: 404 });
  }

  // If the file already has a drive_file_id, reconcile directly to saved without duplicate upload (PRD 5.10)
  if (bookmark.drive_file_id) {
    await supabase
      .from("bookmarks")
      .update({ upload_status: "saved" })
      .eq("id", bookmark.id);
    await supabase
      .from("upload_jobs")
      .update({ status: "saved", error_code: null, error_message: null })
      .eq("id", job.id);

    const { data: reconciled } = await supabase
      .from("bookmarks")
      .select(BOOKMARK_SELECT)
      .eq("id", bookmark.id)
      .single();

    return NextResponse.json({
      bookmark: reconciled ? mapBookmarkRow(reconciled as never) : null,
      reconciled: true,
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Please select the file again to retry uploading to Google Drive." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please attach the file to retry uploading." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const kind: "image" | "file" = bookmark.type === "image" ? "image" : "file";
  const validation = validateUploadPayload({
    kind,
    buffer,
    declaredMime: file.type || bookmark.mime_type || "application/octet-stream",
    fileName: file.name || bookmark.original_filename || "upload.bin",
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  await supabase
    .from("upload_jobs")
    .update({ status: "uploading", retry_count: job.retry_count + 1 })
    .eq("id", job.id);

  await supabase
    .from("bookmarks")
    .update({ upload_status: "uploading" })
    .eq("id", bookmark.id);

  try {
    const accessToken = await getValidDriveToken(user.id);
    const folders = await ensureVaultFolders(accessToken);
    const parentFolderId =
      kind === "image" ? folders.imagesFolderId : folders.filesFolderId;

    const uploaded = await uploadFileToDrive(accessToken, {
      buffer,
      fileName: file.name || bookmark.original_filename || bookmark.title,
      mimeType: validation.mimeType,
      parentFolderId,
    });

    await supabase
      .from("bookmarks")
      .update({
        drive_file_id: uploaded.id,
        drive_web_view_link: uploaded.webViewLink,
        thumbnail_reference: kind === "image" ? `/api/drive/file/${bookmark.id}` : null,
        upload_status: "saved",
      })
      .eq("id", bookmark.id);

    await supabase
      .from("upload_jobs")
      .update({ status: "saved", error_code: null, error_message: null })
      .eq("id", job.id);

    await recordAuditEvent(user.id, "upload_completed", { type: kind, retried: true });

    const { data: fullRow } = await supabase
      .from("bookmarks")
      .select(BOOKMARK_SELECT)
      .eq("id", bookmark.id)
      .single();

    return NextResponse.json({
      bookmark: fullRow ? mapBookmarkRow(fullRow as never) : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Retry upload failed.";
    await supabase
      .from("bookmarks")
      .update({ upload_status: "failed" })
      .eq("id", bookmark.id);
    await supabase
      .from("upload_jobs")
      .update({ status: "failed", error_code: "RETRY_ERROR", error_message: message })
      .eq("id", job.id);

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
