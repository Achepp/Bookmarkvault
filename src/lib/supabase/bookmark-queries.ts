import type { SupabaseClient } from "@supabase/supabase-js";
import type { Bookmark, Folder, Tag, UploadJob } from "@/types/bookmark";

interface RawBookmarkRow {
  id: string;
  user_id: string;
  folder_id: string | null;
  type: "link" | "image" | "file";
  title: string;
  description: string | null;
  notes: string | null;
  url: string | null;
  domain: string | null;
  source_url: string | null;
  drive_file_id: string | null;
  drive_web_view_link: string | null;
  thumbnail_reference: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  upload_status: Bookmark["upload_status"];
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  folders?: Folder | Folder[] | null;
  bookmark_tags?: Array<{ tags: Tag | Tag[] | null }>;
  upload_jobs?: UploadJob[] | null;
}

export function mapBookmarkRow(row: RawBookmarkRow): Bookmark {
  const folderRaw = Array.isArray(row.folders) ? row.folders[0] ?? null : row.folders ?? null;
  const tags: Tag[] = [];
  for (const bt of row.bookmark_tags ?? []) {
    if (!bt.tags) continue;
    if (Array.isArray(bt.tags)) {
      tags.push(...bt.tags);
    } else {
      tags.push(bt.tags);
    }
  }
  const jobs = [...(row.upload_jobs ?? [])].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );

  return {
    id: row.id,
    user_id: row.user_id,
    folder_id: row.folder_id,
    type: row.type,
    title: row.title,
    description: row.description,
    notes: row.notes,
    url: row.url,
    domain: row.domain,
    source_url: row.source_url,
    drive_file_id: row.drive_file_id,
    drive_web_view_link: row.drive_web_view_link,
    thumbnail_reference: row.thumbnail_reference,
    original_filename: row.original_filename,
    mime_type: row.mime_type,
    file_size: row.file_size,
    upload_status: row.upload_status,
    is_favorite: row.is_favorite,
    folder: folderRaw,
    tags,
    latest_upload_job: jobs[0] ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

export const BOOKMARK_SELECT = `
  *,
  folders (*),
  bookmark_tags (
    tags (*)
  ),
  upload_jobs (*)
`;

export async function syncBookmarkTags(
  supabase: SupabaseClient,
  userId: string,
  bookmarkId: string,
  rawTagNames: string[]
): Promise<void> {
  const cleanedNames = Array.from(
    new Set(
      rawTagNames
        .map((t) => t.trim().replace(/^#/, ""))
        .filter((t) => t.length > 0 && t.length <= 40)
    )
  );

  await supabase.from("bookmark_tags").delete().eq("bookmark_id", bookmarkId);

  if (cleanedNames.length === 0) return;

  const { data: existingTags } = await supabase
    .from("tags")
    .select("*")
    .eq("user_id", userId);

  const byLower = new Map<string, Tag>();
  for (const tag of (existingTags ?? []) as Tag[]) {
    byLower.set(tag.name.toLowerCase(), tag);
  }

  const tagIds: string[] = [];
  for (const name of cleanedNames) {
    const found = byLower.get(name.toLowerCase());
    if (found) {
      tagIds.push(found.id);
      continue;
    }

    const { data: created } = await supabase
      .from("tags")
      .insert({ user_id: userId, name })
      .select("*")
      .single();

    if (created) {
      tagIds.push(created.id);
      byLower.set(name.toLowerCase(), created as Tag);
    }
  }

  if (tagIds.length > 0) {
    await supabase
      .from("bookmark_tags")
      .insert(tagIds.map((tagId) => ({ bookmark_id: bookmarkId, tag_id: tagId })));
  }
}
