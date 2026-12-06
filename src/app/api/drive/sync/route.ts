import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import {
  ensureVaultFolders,
  getConfiguredDriveRootFolderId,
  getValidDriveToken,
  listDriveFilesInFolders,
} from "@/lib/google/drive";
import { recordAuditEvent } from "@/lib/analytics/audit";

export async function POST() {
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

  try {
    const accessToken = await getValidDriveToken(user.id);

    const { data: conn } = await supabase
      .from("drive_connections")
      .select(
        "root_folder_id, images_folder_id, files_folder_id, other_folder_id, connection_status"
      )
      .eq("user_id", user.id)
      .maybeSingle();

    const configuredRootId = getConfiguredDriveRootFolderId();
    let rootFolderId = conn?.root_folder_id ?? null;
    let imagesFolderId = conn?.images_folder_id ?? null;
    let filesFolderId = conn?.files_folder_id ?? null;
    let otherFolderId = conn?.other_folder_id ?? null;

    if (!rootFolderId || (configuredRootId && rootFolderId !== configuredRootId)) {
      const ensured = await ensureVaultFolders(accessToken);
      rootFolderId = ensured.rootFolderId;
      imagesFolderId = ensured.imagesFolderId;
      filesFolderId = ensured.filesFolderId;
      otherFolderId = ensured.otherFolderId;

      await supabase
        .from("drive_connections")
        .update({
          root_folder_id: rootFolderId,
          images_folder_id: imagesFolderId,
          files_folder_id: filesFolderId,
          other_folder_id: otherFolderId,
        })
        .eq("user_id", user.id);
    }

    const startFolderIds = [rootFolderId, imagesFolderId, filesFolderId, otherFolderId].filter(
      (id): id is string => Boolean(id)
    );

    const driveFiles = await listDriveFilesInFolders(accessToken, startFolderIds);

    const { data: existingRows, error: existingError } = await supabase
      .from("bookmarks")
      .select("drive_file_id")
      .eq("user_id", user.id)
      .not("drive_file_id", "is", null);

    if (existingError) {
      return NextResponse.json({ error: existingError.message }, { status: 500 });
    }

    const existingIds = new Set(
      (existingRows ?? [])
        .map((row) => row.drive_file_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    );

    const newFiles = driveFiles.filter((file) => !existingIds.has(file.id));

    let importedCount = 0;
    if (newFiles.length > 0) {
      const rowsToInsert = newFiles.map((file) => {
        const isImage = file.mimeType.startsWith("image/");
        return {
          user_id: user.id,
          type: isImage ? "image" : "file",
          title: file.name.trim() || "Untitled Drive File",
          original_filename: file.name,
          mime_type: file.mimeType || "application/octet-stream",
          file_size: file.size,
          drive_file_id: file.id,
          drive_web_view_link: file.webViewLink,
          upload_status: "saved",
          is_favorite: false,
        };
      });

      const { data: insertedRows, error: insertError } = await supabase
        .from("bookmarks")
        .insert(rowsToInsert)
        .select("id, type");

      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      const inserted = insertedRows ?? [];
      importedCount = inserted.length;

      const imageRows = inserted.filter((row) => row.type === "image");
      if (imageRows.length > 0) {
        await Promise.all(
          imageRows.map((row) =>
            supabase
              .from("bookmarks")
              .update({ thumbnail_reference: `/api/drive/file/${row.id}` })
              .eq("id", row.id)
              .eq("user_id", user.id)
          )
        );
      }

      await recordAuditEvent(user.id, "bookmark_created", {
        source: "drive_sync",
        imported: importedCount,
      });
    }

    return NextResponse.json({
      imported: importedCount,
      scanned: driveFiles.length,
      skipped: driveFiles.length - newFiles.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sync files from Google Drive.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
