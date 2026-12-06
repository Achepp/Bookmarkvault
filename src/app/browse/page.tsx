"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, LayoutGrid, List, Plus, Search, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { VaultHeroCard } from "@/components/vault/hero-cards";
import { BookmarkCard } from "@/components/vault/bookmark-card";
import { DeleteBookmarkDialog } from "@/components/vault/delete-bookmark-dialog";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import type { Bookmark, BookmarkType, SortOrder } from "@/types/bookmark";

function BrowseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTypeParam = searchParams.get("type");
  const initialTab: BookmarkType | "all" =
    initialTypeParam === "link" ||
    initialTypeParam === "image" ||
    initialTypeParam === "file"
      ? initialTypeParam
      : "all";

  const { mode, loading, bookmarks, folders, tags, deleteBookmark } = useVault();

  const [tab, setTab] = useState<BookmarkType | "all">(initialTab);
  const [query, setQuery] = useState("");
  const [folderFilter, setFolderFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Bookmark | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bookmarks.filter((b) => {
      if (tab !== "all" && b.type !== tab) return false;
      if (folderFilter === "unfiled" && b.folder_id !== null) return false;
      if (folderFilter !== "all" && folderFilter !== "unfiled" && b.folder_id !== folderFilter)
        return false;
      if (tagFilter !== "all" && !b.tags.some((t) => t.name === tagFilter)) return false;
      if (q) {
        const hay = [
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
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortOrder === "az") {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [bookmarks, tab, folderFilter, tagFilter, query, sortOrder]);

  return (
    <AppShell
      addSheetOpen={addOpen}
      addSheetType={tab === "all" ? "link" : tab}
      onOpenAdd={() => setAddOpen(true)}
      onCloseAdd={() => setAddOpen(false)}
    >
      <div className="space-y-5">
        {/* Header matching design.png right screen */}
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-1 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Browse</span>
          </Link>

          <div className="flex items-center gap-1 rounded-xl border border-[#DCE4F0] bg-white p-1 dark:border-[#253352] dark:bg-[#131C2E]">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
                viewMode === "list"
                  ? "bg-[#1D5FD6] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
                viewMode === "grid"
                  ? "bg-[#1D5FD6] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </header>

        <VaultHeroCard
          fullWidth
          title="All Bookmarks"
          subtitle="Filter by links, images, files, folders, or tags"
          totalCount={filtered.length}
          secondaryCountLabel={`of ${bookmarks.length} total`}
          onPrimaryAction={() => setAddOpen(true)}
          primaryLabel="Add New"
        />

        {/* Type Tabs */}
        <div
          role="tablist"
          aria-label="Filter by item type"
          className="grid grid-cols-4 gap-1.5 rounded-2xl border border-[#DCE4F0] bg-white p-1.5 dark:border-[#253352] dark:bg-[#131C2E]"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "link", label: "Links" },
              { id: "image", label: "Images" },
              { id: "file", label: "Files" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] rounded-xl text-xs font-bold transition sm:text-sm ${
                  active
                    ? "bg-[#1D5FD6] text-white"
                    : "text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter current view..."
              aria-label="Filter bookmarks"
              className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-white pl-10 pr-9 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#475569] hover:bg-[#EEF3FA]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by folder"
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-sm font-medium text-[#0F172A] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
          >
            <option value="all">All Folders</option>
            <option value="unfiled">Unfiled</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-sm font-medium text-[#0F172A] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
            >
              <option value="all">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.name}>
                  #{t.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort bookmarks"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-sm font-medium text-[#0F172A] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="az">A to Z</option>
            </select>
          </div>
        </div>

        {/* Results */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
            <div className="mx-auto flex justify-center">
              <FolderBadgeIcon variant={tab === "all" ? "folder" : tab} size={52} />
            </div>
            <h2 className="mt-4 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              No matching bookmarks
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#475569] dark:text-[#94A3B8]">
              {bookmarks.length === 0
                ? "Add a link, image, or file to populate this view."
                : "Adjust your filters or search query to see other saved items."}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {(query || folderFilter !== "all" || tagFilter !== "all" || tab !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setTab("all");
                    setQuery("");
                    setFolderFilter("all");
                    setTagFilter("all");
                  }}
                  className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-bold text-[#0F172A] dark:border-[#253352] dark:text-[#F8FAFC]"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D5FD6] px-4 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                Add Bookmark
              </button>
            </div>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filtered.map((item) => (
              <BookmarkCard
                key={item.id}
                bookmark={item}
                variant="grid"
                onRequestDelete={(b) => setDeleteTarget(b)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => (
              <BookmarkCard
                key={item.id}
                bookmark={item}
                variant="list"
                onRequestDelete={(b) => setDeleteTarget(b)}
              />
            ))}
          </div>
        )}
      </div>

      <DeleteBookmarkDialog
        bookmark={deleteTarget}
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (b, delDrive) => {
          await deleteBookmark(b.id, delDrive);
        }}
      />
    </AppShell>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F4F7FC] dark:bg-[#0B1120]" />}>
      <BrowseContent />
    </Suspense>
  );
}
