import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { BOOKMARK_SELECT, mapBookmarkRow, syncBookmarkTags } from "@/lib/supabase/bookmark-queries";
import { normalizeAndValidateUrl } from "@/lib/security/url-validator";
import { deleteDriveFile, getValidDriveToken } from "@/lib/google/drive";
import { recordAuditEvent } from "@/lib/analytics/audit";

const UpdateBookmarkSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(2000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  url: z.string().max(2048).optional(),
  folderId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().max(40)).max(25).optional(),
  isFavorite: z.boolean().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("bookmarks")
    .select(BOOKMARK_SELECT)
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "Bookmark not found." }, { status: 404 });
  }

  return NextResponse.json({ bookmark: mapBookmarkRow(data as never) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: z.infer<typeof UpdateBookmarkSchema>;
  try {
    body = UpdateBookmarkSchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid update data." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (body.title !== undefined) updates.title = body.title.trim();
  if (body.description !== undefined) updates.description = body.description?.trim() || null;
  if (body.notes !== undefined) updates.notes = body.notes?.trim() || null;
  if (body.folderId !== undefined) updates.folder_id = body.folderId;
  if (body.isFavorite !== undefined) updates.is_favorite = body.isFavorite;

  if (body.url !== undefined) {
    try {
      const parsed = normalizeAndValidateUrl(body.url);
      updates.url = parsed.toString();
      updates.domain = parsed.hostname.replace(/^www\./, "");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid URL." },
        { status: 400 }
      );
    }
  }

  if (Object.keys(updates).length > 0) {
    const { error } = await supabase
      .from("bookmarks")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  if (body.tags !== undefined) {
    await syncBookmarkTags(supabase, user.id, id, body.tags);
  }

  if (body.isFavorite !== undefined) {
    await recordAuditEvent(user.id, "favorite_toggled", { is_favorite: body.isFavorite });
  }

  const { data: refreshed } = await supabase
    .from("bookmarks")
    .select(BOOKMARK_SELECT)
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  return NextResponse.json({ bookmark: refreshed ? mapBookmarkRow(refreshed as never) : null });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const deleteDrive = searchParams.get("deleteDriveFile") === "true";

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: existing } = await supabase
    .from("bookmarks")
    .select("id, drive_file_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Bookmark not found." }, { status: 404 });
  }

  if (deleteDrive && existing.drive_file_id) {
    try {
      const accessToken = await getValidDriveToken(user.id);
      await deleteDriveFile(accessToken, existing.drive_file_id);
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Could not delete file from Google Drive: ${err.message}`
              : "Could not delete file from Google Drive.",
        },
        { status: 502 }
      );
    }
  }

  const { error } = await supabase
    .from("bookmarks")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, deletedFromDrive: deleteDrive && Boolean(existing.drive_file_id) });
}
