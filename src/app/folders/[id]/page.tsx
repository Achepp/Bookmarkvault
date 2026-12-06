"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { VaultHeroCard } from "@/components/vault/hero-cards";
import { BookmarkCard } from "@/components/vault/bookmark-card";
import { DeleteBookmarkDialog } from "@/components/vault/delete-bookmark-dialog";
import { useVault } from "@/lib/data/vault-store";
import type { Bookmark, BookmarkType, SortOrder } from "@/types/bookmark";

export default function FolderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { mode, loading, folders, bookmarks, deleteBookmark } = useVault();

  const [typeFilter, setTypeFilter] = useState<BookmarkType | "all">("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Bookmark | null>(null);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  const folder = folders.find((f) => f.id === id) ?? null;

  const items = useMemo(() => {
    const filtered = bookmarks.filter((b) => {
      if (b.folder_id !== id) return false;
      if (typeFilter !== "all" && b.type !== typeFilter) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortOrder === "az") {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [bookmarks, id, typeFilter, sortOrder]);

  return (
    <AppShell
      addSheetOpen={addOpen}
      onOpenAdd={() => setAddOpen(true)}
      onCloseAdd={() => setAddOpen(false)}
    >
      <div className="space-y-5">
        <header className="flex items-center justify-between">
          <Link
            href="/folders"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Folders · {folder?.name || "Folder"}</span>
          </Link>
        </header>

        {!folder && !loading ? (
          <div className="rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
            <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Folder not found
            </h1>
            <Link
              href="/folders"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#1D5FD6] px-4 text-sm font-bold text-white"
            >
              Back to Folders
            </Link>
          </div>
        ) : (
          <>
            <VaultHeroCard
              fullWidth
              title={folder?.name || "Folder"}
              subtitle="Bookmarks grouped in this folder"
              totalCount={items.length}
              secondaryCountLabel="Folder view"
              onPrimaryAction={() => setAddOpen(true)}
              primaryLabel="Add Item"
            />

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex gap-1.5 rounded-2xl border border-[#DCE4F0] bg-white p-1 dark:border-[#253352] dark:bg-[#131C2E]">
                {(["all", "link", "image", "file"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`min-h-[40px] rounded-xl px-3.5 text-xs font-bold capitalize transition ${
                      typeFilter === t
                        ? "bg-[#1D5FD6] text-white"
                        : "text-[#475569] dark:text-[#94A3B8]"
                    }`}
                  >
                    {t === "all" ? "All" : `${t}s`}
                  </button>
                ))}
              </div>

              <select
                aria-label="Sort folder bookmarks"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="min-h-[44px] rounded-xl border border-[#DCE4F0] bg-white px-3 text-sm font-medium dark:border-[#253352] dark:bg-[#131C2E]"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="az">A to Z</option>
              </select>
            </div>

            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
                <p className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                  No bookmarks in this folder yet.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <BookmarkCard
                    key={item.id}
                    bookmark={item}
                    onRequestDelete={(b) => setDeleteTarget(b)}
                  />
                ))}
              </div>
            )}
          </>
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
