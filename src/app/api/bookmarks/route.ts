import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { BOOKMARK_SELECT, mapBookmarkRow, syncBookmarkTags } from "@/lib/supabase/bookmark-queries";
import { normalizeAndValidateUrl } from "@/lib/security/url-validator";
import { recordAuditEvent } from "@/lib/analytics/audit";

const CreateLinkSchema = z.object({
  type: z.literal("link").default("link"),
  url: z.string().min(1).max(2048),
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(2000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  folderId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().max(40)).max(25).optional(),
  isFavorite: z.boolean().optional(),
  thumbnailReference: z.string().max(2048).nullable().optional(),
  sourceUrl: z.string().max(2048).nullable().optional(),
});

export async function GET(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ bookmarks: [], total: 0 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const folderId = searchParams.get("folderId");
  const favorite = searchParams.get("favorite");
  const query = searchParams.get("q")?.trim().toLowerCase() || "";
  const tagFilter = searchParams.get("tag")?.trim().toLowerCase() || "";
  const sort = searchParams.get("sort") || "newest";
  const dateRange = searchParams.get("dateRange") || "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "50")));

  let dbQuery = supabase
    .from("bookmarks")
    .select(BOOKMARK_SELECT)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (type && (type === "link" || type === "image" || type === "file")) {
    dbQuery = dbQuery.eq("type", type);
  }
  if (folderId === "unfiled") {
    dbQuery = dbQuery.is("folder_id", null);
  } else if (folderId && folderId !== "all") {
    dbQuery = dbQuery.eq("folder_id", folderId);
  }
  if (favorite === "true") {
    dbQuery = dbQuery.eq("is_favorite", true);
  }
  if (dateRange === "7d" || dateRange === "30d") {
    const days = dateRange === "7d" ? 7 : 30;
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
    dbQuery = dbQuery.gte("created_at", cutoff);
  }

  if (sort === "oldest") {
    dbQuery = dbQuery.order("created_at", { ascending: true });
  } else if (sort === "az") {
    dbQuery = dbQuery.order("title", { ascending: true });
  } else {
    dbQuery = dbQuery.order("created_at", { ascending: false });
  }

  const { data, error } = await dbQuery;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let items = (data ?? []).map((row) => mapBookmarkRow(row as never));

  if (tagFilter) {
    items = items.filter((b) =>
      b.tags.some((t) => t.name.toLowerCase() === tagFilter)
    );
  }

  if (query) {
    items = items.filter((b) => {
      const haystack = [
        b.title,
        b.url,
        b.domain,
        b.description,
        b.notes,
        b.original_filename,
        ...b.tags.map((t) => t.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
    await recordAuditEvent(user.id, "search_performed", { has_results: items.length > 0 });
  }

  const total = items.length;
  const start = (page - 1) * pageSize;
  const paged = items.slice(start, start + pageSize);

  return NextResponse.json({ bookmarks: paged, total, page, pageSize });
}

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

  let body: z.infer<typeof CreateLinkSchema>;
  try {
    body = CreateLinkSchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid bookmark data." },
      { status: 400 }
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = normalizeAndValidateUrl(body.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid URL." },
      { status: 400 }
    );
  }

  const domain = parsedUrl.hostname.replace(/^www\./, "");
  const title = body.title?.trim() || domain;

  const { data: inserted, error } = await supabase
    .from("bookmarks")
    .insert({
      user_id: user.id,
      folder_id: body.folderId ?? null,
      type: "link",
      title,
      description: body.description?.trim() || null,
      notes: body.notes?.trim() || null,
      url: parsedUrl.toString(),
      domain,
      source_url: body.sourceUrl || parsedUrl.toString(),
      thumbnail_reference: body.thumbnailReference || null,
      upload_status: "saved",
      is_favorite: Boolean(body.isFavorite),
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: error?.message || "Failed to save bookmark." },
      { status: 500 }
    );
  }

  if (body.tags && body.tags.length > 0) {
    await syncBookmarkTags(supabase, user.id, inserted.id, body.tags);
  }

  const { data: fullRow } = await supabase
    .from("bookmarks")
    .select(BOOKMARK_SELECT)
    .eq("id", inserted.id)
    .single();

  await recordAuditEvent(user.id, "bookmark_created", { type: "link" });

  return NextResponse.json(
    { bookmark: fullRow ? mapBookmarkRow(fullRow as never) : null },
    { status: 201 }
  );
}
