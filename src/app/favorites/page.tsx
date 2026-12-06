"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { BookmarkCard } from "@/components/vault/bookmark-card";
import { DeleteBookmarkDialog } from "@/components/vault/delete-bookmark-dialog";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import type { Bookmark, BookmarkType } from "@/types/bookmark";

export default function FavoritesPage() {
  const router = useRouter();
  const { mode, loading, bookmarks, deleteBookmark } = useVault();
  const [typeFilter, setTypeFilter] = useState<BookmarkType | "all">("all");
  const [deleteTarget, setDeleteTarget] = useState<Bookmark | null>(null);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  const favorites = useMemo(
    () =>
      bookmarks.filter((b) => {
        if (!b.is_favorite) return false;
        if (typeFilter !== "all" && b.type !== typeFilter) return false;
        return true;
      }),
    [bookmarks, typeFilter]
  );

  return (
    <AppShell>
      <div className="space-y-5">
        <header>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Favorites</span>
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Favorite Bookmarks
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            Starred items stay here for fast access. Unstarring removes an item from Favorites without deleting it.
          </p>
        </header>

        <div
          role="tablist"
          aria-label="Filter favorites by type"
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
            const active = typeFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTypeFilter(item.id)}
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

        {favorites.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
            <div className="mx-auto flex justify-center">
              <FolderBadgeIcon variant="favorite" size={52} />
            </div>
            <h2 className="mt-4 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              No favorite items yet
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#475569] dark:text-[#94A3B8]">
              Tap the star icon on any link, image, or file to pin it here.
            </p>
            <Link
              href="/browse"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white"
            >
              Browse Bookmarks
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {favorites.map((item) => (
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
