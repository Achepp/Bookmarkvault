"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { MoreHorizontal, FolderOpen, Plus, RefreshCw, Cloud, CheckCircle2, AlertTriangle, CloudOff } from "lucide-react";
import { GoogleDriveGlyph, VaultLogo } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import { formatBytes } from "@/lib/utils";

export function VaultHeroCard({
  title = "Bookmark Vault",
  subtitle,
  totalCount,
  secondaryCountLabel,
  progressPercent,
  onPrimaryAction,
  primaryLabel = "Add Item",
  fullWidth = false,
}: {
  title?: string;
  subtitle?: string;
  totalCount: number;
  secondaryCountLabel?: string;
  progressPercent?: number;
  onPrimaryAction: () => void;
  primaryLabel?: string;
  fullWidth?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const pct =
    typeof progressPercent === "number"
      ? Math.max(8, Math.min(100, progressPercent))
      : totalCount > 0
      ? Math.min(100, Math.max(12, totalCount * 10))
      : 0;

  return (
    <div
      className={`hero-vault-gradient relative flex flex-col justify-between rounded-[22px] p-5 text-white ${
        fullWidth ? "w-full" : "min-w-[248px] flex-1 snap-start sm:min-w-0"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/95 shadow-sm">
            <VaultLogo size={30} />
          </div>
          {fullWidth && (
            <div className="min-w-0">
              <h2 className="truncate text-xl font-bold tracking-tight text-white">
                {title}
              </h2>
              {subtitle && (
                <p className="truncate text-xs font-medium text-white/90">{subtitle}</p>
              )}
            </div>
          )}
        </div>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Vault card actions"
            aria-expanded={menuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/95 transition hover:bg-white/15 active:scale-95"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-12 z-20 w-48 rounded-2xl border border-[#DCE4F0] bg-white p-1.5 text-[#0F172A] shadow-lg dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]">
              <Link
                href="/browse"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-[#EEF3FA] dark:hover:bg-[#1B2740]"
              >
                <FolderOpen className="h-4 w-4 text-[#1D5FD6]" />
                Browse All Items
              </Link>
              <Link
                href="/folders"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-[#EEF3FA] dark:hover:bg-[#1B2740]"
              >
                <FolderOpen className="h-4 w-4 text-[#F59E0B]" />
                Manage Folders
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onPrimaryAction();
                }}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium hover:bg-[#EEF3FA] dark:hover:bg-[#1B2740]"
              >
                <Plus className="h-4 w-4 text-[#1D5FD6]" />
                {primaryLabel}
              </button>
            </div>
          )}
        </div>
      </div>

      {!fullWidth && (
        <div className="mt-4">
          <h2 className="text-lg font-bold tracking-tight text-white">{title}</h2>
          {subtitle && <p className="text-xs font-medium text-white/90">{subtitle}</p>}
        </div>
      )}

      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-[#FACC15] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs font-semibold text-white/95">
          <span>
            {totalCount} {totalCount === 1 ? "item" : "items"} saved
          </span>
          <span>{secondaryCountLabel || "Library"}</span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrimaryAction}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white px-5 text-sm font-bold text-[#1D5FD6] transition hover:bg-[#F8FAFC] active:scale-[0.98]"
        >
          {primaryLabel}
        </button>
        <Link
          href="/browse"
          aria-label="Browse all saved items"
          className="flex min-h-[44px] items-center px-2 text-xs font-semibold tracking-widest text-white/85 transition hover:text-white"
        >
          &gt;&gt;&gt;
        </Link>
      </div>
    </div>
  );
}

export function DriveHeroCard() {
  const { mode, driveConnection, driveQuota, connectDrive, refresh } = useVault();
  const [refreshing, setRefreshing] = useState(false);

  const status = driveConnection?.connection_status || "disconnected";
  const isConnected = status === "connected";
  const needsReconnect = status === "needs_reconnect";

  const usedLabel = driveQuota ? formatBytes(driveQuota.usedBytes) : "0 B";
  const limitLabel = driveQuota?.limitBytes ? formatBytes(driveQuota.limitBytes) : "Personal Drive";
  const quotaPct =
    driveQuota?.limitBytes && driveQuota.limitBytes > 0
      ? Math.min(100, Math.max(4, Math.round((driveQuota.usedBytes / driveQuota.limitBytes) * 100)))
      : isConnected
      ? 24
      : 0;

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="hero-drive-gradient relative flex min-w-[248px] flex-1 snap-start flex-col justify-between rounded-[22px] p-5 text-white sm:min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/95 shadow-sm">
          <GoogleDriveGlyph size={26} />
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          aria-label="Refresh Google Drive status"
          className="flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 active:scale-95"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="mt-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold tracking-tight text-white">G Drive</h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            {isConnected ? (
              <>
                <CheckCircle2 className="h-3 w-3" />
                Connected
              </>
            ) : needsReconnect ? (
              <>
                <AlertTriangle className="h-3 w-3" />
                Reconnect
              </>
            ) : (
              <>
                <CloudOff className="h-3 w-3" />
                Disconnected
              </>
            )}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs font-medium text-white/90">
          {isConnected
            ? driveConnection?.google_account_email || "Bookmark Vault folder ready"
            : mode === "local-preview"
            ? "Local device storage active"
            : "Connect personal Drive for files"}
        </p>
      </div>

      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-[#FACC15] transition-all duration-300"
            style={{ width: `${quotaPct}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs font-semibold text-white/95">
          <span>{usedLabel}</span>
          <span>{limitLabel}</span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        {isConnected ? (
          <Link
            href="/settings"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white px-5 text-sm font-bold text-[#5B4AD1] transition hover:bg-[#F8FAFC] active:scale-[0.98]"
          >
            Manage
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => connectDrive("/")}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-white px-5 text-sm font-bold text-[#5B4AD1] transition hover:bg-[#F8FAFC] active:scale-[0.98]"
          >
            <Cloud className="h-4 w-4" />
            {needsReconnect ? "Reconnect" : "Connect"}
          </button>
        )}

        <Link
          href="/settings"
          aria-label="Drive connection settings"
          className="flex min-h-[44px] items-center px-2 text-xs font-semibold tracking-widest text-white/85 transition hover:text-white"
        >
          &gt;&gt;&gt;
        </Link>
      </div>
    </div>
  );
}
