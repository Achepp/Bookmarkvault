"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Search, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { BookmarkCard } from "@/components/vault/bookmark-card";
import { DeleteBookmarkDialog } from "@/components/vault/delete-bookmark-dialog";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import type { Bookmark, BookmarkType, SortOrder } from "@/types/bookmark";

export default function SearchPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const { mode, loading, bookmarks, folders, tags, deleteBookmark } = useVault();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<BookmarkType | "all">("all");
  const [folderFilter, setFolderFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [dateRange, setDateRange] = useState<"all" | "7d" | "30d">("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [deleteTarget, setDeleteTarget] = useState<Bookmark | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cutoff =
      dateRange === "7d"
        ? Date.now() - 7 * 86_400_000
        : dateRange === "30d"
        ? Date.now() - 30 * 86_400_000
        : 0;

    const list = bookmarks.filter((b) => {
      if (typeFilter !== "all" && b.type !== typeFilter) return false;
      if (folderFilter === "unfiled" && b.folder_id !== null) return false;
      if (folderFilter !== "all" && folderFilter !== "unfiled" && b.folder_id !== folderFilter)
        return false;
      if (tagFilter !== "all" && !b.tags.some((t) => t.name === tagFilter)) return false;
      if (favoriteOnly && !b.is_favorite) return false;
      if (cutoff && new Date(b.created_at).getTime() < cutoff) return false;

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
  }, [
    bookmarks,
    query,
    typeFilter,
    folderFilter,
    tagFilter,
    favoriteOnly,
    dateRange,
    sortOrder,
  ]);

  function clearSearch() {
    setQuery("");
    setTypeFilter("all");
    setFolderFilter("all");
    setTagFilter("all");
    setFavoriteOnly(false);
    setDateRange("all");
    inputRef.current?.focus();
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <header>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Search</span>
          </Link>
        </header>

        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#1D5FD6] dark:text-[#60A5FA]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, URL, filename, description, or tag..."
            aria-label="Global bookmark search"
            className="min-h-[52px] w-full rounded-2xl border border-[#DCE4F0] bg-white pl-12 pr-12 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B] shadow-xs dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <select
            aria-label="Type filter"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as BookmarkType | "all")}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-xs font-semibold dark:border-[#253352] dark:bg-[#131C2E]"
          >
            <option value="all">All Types</option>
            <option value="link">Links</option>
            <option value="image">Images</option>
            <option value="file">Files</option>
          </select>

          <select
            aria-label="Folder filter"
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-xs font-semibold dark:border-[#253352] dark:bg-[#131C2E]"
          >
            <option value="all">All Folders</option>
            <option value="unfiled">Unfiled</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Tag filter"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-xs font-semibold dark:border-[#253352] dark:bg-[#131C2E]"
          >
            <option value="all">All Tags</option>
            {tags.map((t) => (
              <option key={t.id} value={t.name}>
                #{t.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Date range filter"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as "all" | "7d" | "30d")}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-xs font-semibold dark:border-[#253352] dark:bg-[#131C2E]"
          >
            <option value="all">Any Date</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>

          <select
            aria-label="Sort results"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            className="col-span-2 min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-xs font-semibold sm:col-span-1 dark:border-[#253352] dark:bg-[#131C2E]"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="az">A to Z</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
          <span>
            {results.length} {results.length === 1 ? "result" : "results"}
            {query.trim() ? ` for "${query.trim()}"` : ""}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={favoriteOnly}
              onChange={(e) => setFavoriteOnly(e.target.checked)}
              className="h-4 w-4 accent-[#1D5FD6]"
            />
            <span>Favorites only</span>
          </label>
        </div>

        {results.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
            <div className="mx-auto flex justify-center">
              <FolderBadgeIcon variant="link" size={50} />
            </div>
            <h2 className="mt-4 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              No results found
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#475569] dark:text-[#94A3B8]">
              Try a different keyword or clear active filters to search your entire library.
            </p>
            <button
              type="button"
              onClick={clearSearch}
              className="mt-4 min-h-[44px] rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white"
            >
              Clear Search
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {results.map((item) => (
              <BookmarkCard
                key={item.id}
                bookmark={item}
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
