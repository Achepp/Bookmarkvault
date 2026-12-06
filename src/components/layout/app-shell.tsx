"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FolderOpen,
  HardDrive,
  Home,
  LayoutGrid,
  Plus,
  Search,
  Settings,
  Star,
} from "lucide-react";
import { VaultLogo } from "@/components/brand/vault-icons";
import { AddBookmarkSheet } from "@/components/vault/add-bookmark-sheet";
import { useVault } from "@/lib/data/vault-store";
import type { BookmarkType } from "@/types/bookmark";

const SIDEBAR_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/browse", label: "Browse", icon: LayoutGrid },
  { href: "/folders", label: "Folders", icon: FolderOpen },
  { href: "/drive", label: "G Drive", icon: HardDrive },
  { href: "/favorites", label: "Favorites", icon: Star },
  { href: "/search", label: "Search", icon: Search },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  children,
  onOpenAdd,
  addSheetOpen,
  addSheetType = "link",
  onCloseAdd,
}: {
  children: React.ReactNode;
  onOpenAdd?: (type?: BookmarkType) => void;
  addSheetOpen?: boolean;
  addSheetType?: BookmarkType;
  onCloseAdd?: () => void;
}) {
  const pathname = usePathname();
  const { driveConnection, mode } = useVault();
  const [internalAddOpen, setInternalAddOpen] = useState(false);
  const [internalAddType, setInternalAddType] = useState<BookmarkType>("link");

  const isSheetOpen = addSheetOpen ?? internalAddOpen;
  const activeType = addSheetOpen !== undefined ? addSheetType : internalAddType;

  function handleOpenAdd(type: BookmarkType = "link") {
    if (onOpenAdd) {
      onOpenAdd(type);
    } else {
      setInternalAddType(type);
      setInternalAddOpen(true);
    }
  }

  function handleCloseAdd() {
    if (onCloseAdd) {
      onCloseAdd();
    } else {
      setInternalAddOpen(false);
    }
  }

  const isConnected = driveConnection?.connection_status === "connected";

  return (
    <div className="min-h-dvh bg-[#F4F7FC] text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      <div className="mx-auto flex min-h-dvh max-w-6xl">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[#DCE4F0] bg-white px-4 py-6 lg:flex dark:border-[#253352] dark:bg-[#131C2E]">
          <div>
            <Link
              href="/"
              className="flex items-center gap-3 rounded-xl px-2 py-1.5"
            >
              <VaultLogo size={36} />
              <div>
                <span className="block text-base font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Bookmark Vault
                </span>
                <span className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  Personal Digital Library
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => handleOpenAdd("link")}
              className="fab-vault-shadow mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D5FD6] px-4 text-sm font-bold text-white transition hover:bg-[#174EB5] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              Add Bookmark
            </button>

            <nav aria-label="Primary navigation" className="mt-6 space-y-1">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition ${
                      active
                        ? "bg-[#EEF3FA] text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#60A5FA]"
                        : "text-[#475569] hover:bg-[#F4F7FC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]/60 dark:hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <Link
            href="/settings"
            className="rounded-2xl border border-[#DCE4F0] bg-[#F4F7FC] p-3.5 transition hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#0B1120]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Google Drive
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                  isConnected
                    ? "text-[#15803D] dark:text-[#4ADE80]"
                    : "text-[#475569] dark:text-[#94A3B8]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isConnected ? "bg-[#15803D] dark:bg-[#4ADE80]" : "bg-[#64748B]"
                  }`}
                />
                {isConnected ? "Connected" : mode === "local-preview" ? "Local" : "Disconnected"}
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
              {isConnected
                ? driveConnection?.google_account_email || "Bookmark Vault folder synced"
                : "Manage storage & sync in Settings"}
            </p>
          </Link>
        </aside>

        {/* Main Scrollable Content */}
        <main className="min-w-0 flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-10 lg:pt-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation matching design.png */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DCE4F0] bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md lg:hidden dark:border-[#253352] dark:bg-[#131C2E]/95"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          <Link
            href="/"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
              pathname === "/"
                ? "text-[#1D5FD6] dark:text-[#60A5FA]"
                : "text-[#475569] dark:text-[#94A3B8]"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Home</span>
            {pathname === "/" && (
              <span className="h-1 w-1 rounded-full bg-[#1D5FD6] dark:bg-[#60A5FA]" />
            )}
          </Link>

          <Link
            href="/browse"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
              pathname.startsWith("/browse")
                ? "text-[#1D5FD6] dark:text-[#60A5FA]"
                : "text-[#475569] dark:text-[#94A3B8]"
            }`}
          >
            <LayoutGrid className="h-5 w-5" />
            <span>Browse</span>
            {pathname.startsWith("/browse") && (
              <span className="h-1 w-1 rounded-full bg-[#1D5FD6] dark:bg-[#60A5FA]" />
            )}
          </Link>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => handleOpenAdd("link")}
              aria-label="Add bookmark"
              className="fab-vault-shadow -mt-5 flex h-14 w-14 items-center justify-center rounded-[18px] bg-[#1D5FD6] text-white transition hover:bg-[#174EB5] active:scale-95"
            >
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </button>
          </div>

          <Link
            href="/favorites"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
              pathname.startsWith("/favorites")
                ? "text-[#1D5FD6] dark:text-[#60A5FA]"
                : "text-[#475569] dark:text-[#94A3B8]"
            }`}
          >
            <Star className="h-5 w-5" />
            <span>Favorites</span>
            {pathname.startsWith("/favorites") && (
              <span className="h-1 w-1 rounded-full bg-[#1D5FD6] dark:bg-[#60A5FA]" />
            )}
          </Link>

          <Link
            href="/settings"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
              pathname.startsWith("/settings")
                ? "text-[#1D5FD6] dark:text-[#60A5FA]"
                : "text-[#475569] dark:text-[#94A3B8]"
            }`}
          >
            <Settings className="h-5 w-5" />
            <span>Settings</span>
            {pathname.startsWith("/settings") && (
              <span className="h-1 w-1 rounded-full bg-[#1D5FD6] dark:bg-[#60A5FA]" />
            )}
          </Link>
        </div>
      </nav>

      <AddBookmarkSheet
        open={isSheetOpen}
        initialType={activeType}
        onClose={handleCloseAdd}
      />
    </div>
  );
}
