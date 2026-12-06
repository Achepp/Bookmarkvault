"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Cloud,
  CloudOff,
  FileText,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { DriveHeroCard, VaultHeroCard } from "@/components/vault/hero-cards";
import { BookmarkCard } from "@/components/vault/bookmark-card";
import { DeleteBookmarkDialog } from "@/components/vault/delete-bookmark-dialog";
import { useVault } from "@/lib/data/vault-store";
import { getUserInitials } from "@/lib/utils";
import type { Bookmark, BookmarkType } from "@/types/bookmark";

export default function HomePage() {
  const router = useRouter();
  const {
    mode,
    loading,
    error,
    user,
    driveConnection,
    bookmarks,
    folders,
    deleteBookmark,
    refresh,
  } = useVault();

  const [addOpen, setAddOpen] = useState(false);
  const [addType, setAddType] = useState<BookmarkType>("link");
  const [deleteTarget, setDeleteTarget] = useState<Bookmark | null>(null);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  function openAddWith(type: BookmarkType) {
    setAddType(type);
    setAddOpen(true);
  }

  if (loading || mode === "unauthenticated") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F7FC] px-4 text-center dark:bg-[#0B1120]">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D5FD6]" />
        <p className="mt-3 text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
          Loading your Bookmark Vault...
        </p>
      </div>
    );
  }

  const linkCount = bookmarks.filter((b) => b.type === "link").length;
  const imageCount = bookmarks.filter((b) => b.type === "image").length;
  const fileCount = bookmarks.filter((b) => b.type === "file").length;
  const favoriteCount = bookmarks.filter((b) => b.is_favorite).length;
  const recentBookmarks = bookmarks.slice(0, 6);

  const displayName = user?.full_name || user?.email || "Vault Member";
  const initials = getUserInitials(user?.full_name, user?.email);
  const isDriveConnected = driveConnection?.connection_status === "connected";

  const categories = [
    {
      label: "Links",
      count: linkCount,
      href: "/browse?type=link",
      variant: "link" as const,
    },
    {
      label: "Images",
      count: imageCount,
      href: "/browse?type=image",
      variant: "image" as const,
    },
    {
      label: "Files",
      count: fileCount,
      href: "/browse?type=file",
      variant: "file" as const,
    },
    {
      label: "Favorites",
      count: favoriteCount,
      href: "/favorites",
      variant: "favorite" as const,
    },
  ];

  return (
    <AppShell
      addSheetOpen={addOpen}
      addSheetType={addType}
      onOpenAdd={(t) => openAddWith(t ?? "link")}
      onCloseAdd={() => setAddOpen(false)}
    >
      <div className="space-y-6">
        {/* Top Row: Drive status pill + User avatar (matches design.png top bar) */}
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/settings"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#DCE4F0] bg-white px-4 text-xs font-bold text-[#1D5FD6] shadow-xs transition hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#60A5FA]"
          >
            {isDriveConnected ? (
              <Cloud className="h-4 w-4 text-[#15803D] dark:text-[#4ADE80]" />
            ) : (
              <CloudOff className="h-4 w-4 text-[#475569] dark:text-[#94A3B8]" />
            )}
            <span>
              {isDriveConnected
                ? "Drive Connected"
                : mode === "local-preview"
                ? "Local Preview"
                : "Connect Drive"}
            </span>
          </Link>

          <Link
            href="/settings"
            aria-label="Account and settings"
            className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#1D5FD6] text-sm font-bold text-white shadow-xs dark:border-[#253352]"
          >
            {user?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar_url}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </Link>
        </header>

        {/* Greeting + Quick Search */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
              Hello,
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-[28px] dark:text-[#F8FAFC]">
              {displayName}
            </h1>
            <p className="mt-0.5 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              Organize your links, images, and Drive files in one vault.
            </p>
          </div>
          <Link
            href="/browse"
            aria-label="Filter and sort bookmarks"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#0F172A] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </Link>
        </div>

        {/* Search Trigger Bar */}
        <Link
          href="/search"
          className="flex min-h-[48px] items-center gap-3 rounded-2xl border border-[#DCE4F0] bg-white px-4 text-sm font-medium text-[#475569] transition hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#94A3B8]"
        >
          <Search className="h-4 w-4 text-[#1D5FD6] dark:text-[#60A5FA]" />
          <span>Search titles, URLs, filenames, or #tags...</span>
        </Link>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-[#FEE2E2] p-4 text-sm text-[#DC2626] dark:border-[#7F1D1D] dark:bg-[#7F1D1D]/30 dark:text-[#FCA5A5]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="min-h-[40px] rounded-xl bg-white px-3.5 text-xs font-bold text-[#DC2626]"
            >
              Retry
            </button>
          </div>
        )}

        {/* Dual Hero Cards matching design.png */}
        <section aria-label="Vault and Drive overview">
          <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
            <VaultHeroCard
              totalCount={bookmarks.length}
              secondaryCountLabel={`${folders.length} folders`}
              onPrimaryAction={() => openAddWith("link")}
              primaryLabel="Add Item"
            />
            <DriveHeroCard />
          </div>
        </section>

        {/* Quick Actions (PRD 7.3) */}
        <section aria-label="Quick actions" className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => openAddWith("link")}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#DCE4F0] bg-white px-3 text-xs font-bold text-[#0F172A] transition hover:border-[#1D5FD6]/40 hover:text-[#1D5FD6] active:scale-[0.98] sm:text-sm dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
          >
            <Globe className="h-4 w-4 text-[#1D5FD6]" />
            <span>Add Link</span>
          </button>
          <button
            type="button"
            onClick={() => openAddWith("image")}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#DCE4F0] bg-white px-3 text-xs font-bold text-[#0F172A] transition hover:border-[#1D5FD6]/40 hover:text-[#1D5FD6] active:scale-[0.98] sm:text-sm dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
          >
            <ImageIcon className="h-4 w-4 text-[#0EA5E9]" />
            <span>Upload Image</span>
          </button>
          <button
            type="button"
            onClick={() => openAddWith("file")}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#DCE4F0] bg-white px-3 text-xs font-bold text-[#0F172A] transition hover:border-[#1D5FD6]/40 hover:text-[#1D5FD6] active:scale-[0.98] sm:text-sm dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
          >
            <FileText className="h-4 w-4 text-[#5B4AD1]" />
            <span>Upload File</span>
          </button>
        </section>

        {/* Categories 2x2 Grid (matches design.png yellow folder cards) */}
        <section aria-labelledby="categories-heading">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2
                id="categories-heading"
                className="text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Categories
              </h2>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Total {bookmarks.length} {bookmarks.length === 1 ? "item" : "items"}
              </p>
            </div>
            <Link
              href="/browse"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-bold text-[#1D5FD6] hover:underline dark:text-[#60A5FA]"
            >
              View All
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.label}
                href={cat.href}
                className="flex items-center gap-3 rounded-2xl border border-[#DCE4F0] bg-white p-3.5 transition hover:border-[#1D5FD6]/40 active:scale-[0.99] dark:border-[#253352] dark:bg-[#131C2E]"
              >
                <FolderBadgeIcon variant={cat.variant} size={44} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {cat.label}
                  </p>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    {cat.count} {cat.count === 1 ? "item" : "items"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Folders Strip */}
        <section aria-labelledby="folders-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2
              id="folders-heading"
              className="text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Folders
            </h2>
            <Link
              href="/folders"
              className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-bold text-[#1D5FD6] hover:underline dark:text-[#60A5FA]"
            >
              <FolderPlus className="h-4 w-4" />
              Manage
            </Link>
          </div>

          {folders.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-[#DCE4F0] bg-white p-4 dark:border-[#253352] dark:bg-[#131C2E]">
              <p className="text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                No folders created yet. Group related links and files by project or topic.
              </p>
              <Link
                href="/folders"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#EEF3FA] px-4 text-xs font-bold text-[#1D5FD6] transition hover:bg-[#DCE4F0] dark:bg-[#1B2740] dark:text-[#60A5FA]"
              >
                <Plus className="h-4 w-4" />
                Create Folder
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {folders.slice(0, 6).map((folder) => {
                const count = bookmarks.filter((b) => b.folder_id === folder.id).length;
                return (
                  <Link
                    key={folder.id}
                    href={`/folders/${folder.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-[#DCE4F0] bg-white p-3.5 transition hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#131C2E]"
                  >
                    <FolderBadgeIcon variant="folder" size={40} tintColor={folder.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {folder.name}
                      </p>
                      <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                        {count} {count === 1 ? "item" : "items"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Recently Saved */}
        <section aria-labelledby="recent-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2
              id="recent-heading"
              className="text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Recently Saved
            </h2>
            {bookmarks.length > 0 && (
              <Link
                href="/browse"
                className="inline-flex min-h-[44px] items-center px-2 text-sm font-bold text-[#1D5FD6] hover:underline dark:text-[#60A5FA]"
              >
                See all
              </Link>
            )}
          </div>

          {recentBookmarks.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
              <div className="mx-auto flex justify-center">
                <FolderBadgeIcon variant="link" size={56} />
              </div>
              <h3 className="mt-4 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Your vault is empty
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-[#475569] dark:text-[#94A3B8]">
                Save your first website link, image, or document to start building your personal library.
              </p>
              <button
                type="button"
                onClick={() => openAddWith("link")}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white transition hover:bg-[#174EB5]"
              >
                <Plus className="h-4 w-4" />
                Save First Bookmark
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentBookmarks.map((item) => (
                <BookmarkCard
                  key={item.id}
                  bookmark={item}
                  onRequestDelete={(b) => setDeleteTarget(b)}
                />
              ))}
            </div>
          )}
        </section>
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
