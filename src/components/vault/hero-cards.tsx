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
      className={`hero-vault-gradient relative flex w-full min-w-0 flex-col justify-between text-white ${
        fullWidth
          ? "rounded-[22px] p-5"
          : "rounded-[20px] p-3.5 sm:rounded-[22px] sm:p-5"
      }`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex shrink-0 items-center justify-center rounded-full bg-white/95 shadow-sm ${
              fullWidth
                ? "h-12 w-12"
                : "h-9 w-9 sm:h-12 sm:w-12 [&>svg]:h-[22px] [&>svg]:w-[22px] sm:[&>svg]:h-[30px] sm:[&>svg]:w-[30px]"
            }`}
          >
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
            className={`flex items-center justify-center rounded-full text-white/95 transition hover:bg-white/15 active:scale-95 ${
              fullWidth
                ? "h-11 w-11"
                : "-mr-1 h-8 w-8 sm:mr-0 sm:h-11 sm:w-11"
            }`}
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
        <div className="mt-2.5 sm:mt-4">
          <h2 className="truncate text-sm font-bold tracking-tight text-white sm:text-lg">
            {title}
          </h2>
          {subtitle && (
            <p className="truncate text-[11px] font-medium text-white/90 sm:text-xs">
              {subtitle}
            </p>
          )}
        </div>
      )}

      <div className={fullWidth ? "mt-4" : "mt-3 sm:mt-4"}>
        <div
          className={`w-full overflow-hidden rounded-full bg-white/25 ${
            fullWidth ? "h-2" : "h-1.5 sm:h-2"
          }`}
        >
          <div
            className="h-full rounded-full bg-[#FACC15] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className={`flex items-center justify-between gap-1 font-semibold text-white/95 ${
            fullWidth
              ? "mt-2 text-xs"
              : "mt-1.5 text-[11px] sm:mt-2 sm:text-xs"
          }`}
        >
          <span className="truncate">
            {totalCount} {totalCount === 1 ? "item" : "items"}
            {fullWidth ? " saved" : <span className="hidden sm:inline"> saved</span>}
          </span>
          <span className="shrink-0">{secondaryCountLabel || "Library"}</span>
        </div>
      </div>

      <div
        className={`flex items-center justify-between ${
          fullWidth ? "mt-4 gap-2" : "mt-3 gap-1 sm:mt-4 sm:gap-2"
        }`}
      >
        <button
          type="button"
          onClick={onPrimaryAction}
          className={`inline-flex items-center justify-center rounded-full bg-white font-bold text-[#1D5FD6] transition hover:bg-[#F8FAFC] active:scale-[0.98] ${
            fullWidth
              ? "min-h-[44px] px-5 text-sm"
              : "min-h-[36px] px-3 text-xs sm:min-h-[44px] sm:px-5 sm:text-sm"
          }`}
        >
          {primaryLabel}
        </button>
        <Link
          href="/browse"
          aria-label="Browse all saved items"
          className={`flex items-center font-semibold tracking-widest text-white/85 transition hover:text-white ${
            fullWidth
              ? "min-h-[44px] px-2 text-xs"
              : "min-h-[36px] px-1 text-[11px] sm:min-h-[44px] sm:px-2 sm:text-xs"
          }`}
        >
          &gt;&gt;&gt;
        </Link>
      </div>
    </div>
  );
}

export function DriveHeroCard() {
  const { mode, driveConnection, driveQuota, connectDrive, syncDrive, refresh } = useVault();
  const [refreshing, setRefreshing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [multiAccounts, setMultiAccounts] = useState<
    Array<{ id: string; email: string; quota: { usedBytes: number; limitBytes: number | null } | null }>
  >([]);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/drive/accounts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.accounts)) {
          setMultiAccounts(d.accounts);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, [driveConnection?.connection_status]);

  const status = driveConnection?.connection_status || "disconnected";
  const accountCount = multiAccounts.length;
  const isConnected = status === "connected" || accountCount > 0;
  const needsReconnect = !isConnected && status === "needs_reconnect";

  const combinedUsed =
    accountCount > 0
      ? multiAccounts.reduce((sum, a) => sum + (a.quota?.usedBytes ?? 0), 0)
      : driveQuota?.usedBytes ?? 0;
  const combinedLimit =
    accountCount > 0
      ? multiAccounts.reduce((sum, a) => sum + (a.quota?.limitBytes ?? 0), 0) || null
      : driveQuota?.limitBytes ?? null;

  const usedLabel = formatBytes(combinedUsed);
  const limitLabel = combinedLimit ? formatBytes(combinedLimit) : "Personal Drive";
  const quotaPct =
    combinedLimit && combinedLimit > 0
      ? Math.min(100, Math.max(4, Math.round((combinedUsed / combinedLimit) * 100)))
      : isConnected
      ? 24
      : 0;

  async function handleRefresh() {
    setRefreshing(true);
    setSyncFeedback(null);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    try {
      if (mode === "supabase" && isConnected) {
        const res = await syncDrive();
        setSyncFeedback(
          res.imported > 0 ? `+${res.imported} synced` : "Up to date"
        );
      } else {
        await refresh();
      }
    } catch (err) {
      setSyncFeedback(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setRefreshing(false);
      feedbackTimerRef.current = setTimeout(() => setSyncFeedback(null), 4000);
    }
  }

  return (
    <div className="hero-drive-gradient relative flex w-full min-w-0 flex-col justify-between rounded-[20px] p-3.5 text-white sm:rounded-[22px] sm:p-5">
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/95 shadow-sm sm:h-12 sm:w-12 [&>svg]:h-[20px] [&>svg]:w-[20px] sm:[&>svg]:h-[26px] sm:[&>svg]:w-[26px]">
          <GoogleDriveGlyph size={26} />
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          aria-label="Refresh Google Drive status"
          className="-mr-1 flex h-8 w-8 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 active:scale-95 sm:mr-0 sm:h-11 sm:w-11"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="mt-2.5 sm:mt-4">
        <div className="flex flex-wrap items-center gap-1 sm:gap-2">
          <h2 className="text-sm font-bold tracking-tight text-white sm:text-lg">G Drive</h2>
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white sm:gap-1 sm:px-2.5 sm:text-[11px]">
            {isConnected ? (
              <>
                <CheckCircle2 className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                {accountCount > 1 ? `${accountCount} Akun` : "Connected"}
              </>
            ) : needsReconnect ? (
              <>
                <AlertTriangle className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                Reconnect
              </>
            ) : (
              <>
                <CloudOff className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                Disconnected
              </>
            )}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[11px] font-medium text-white/90 sm:text-xs">
          {syncFeedback
            ? syncFeedback
            : accountCount > 1
            ? multiAccounts.map((a) => a.email).join(", ")
            : isConnected
            ? multiAccounts[0]?.email ||
              driveConnection?.google_account_email ||
              "Bookmark Vault folder ready"
            : mode === "local-preview"
            ? "Local device storage active"
            : "Connect personal Drive for files"}
        </p>
      </div>

      <div className="mt-3 sm:mt-4">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25 sm:h-2">
          <div
            className="h-full rounded-full bg-[#FACC15] transition-all duration-300"
            style={{ width: `${quotaPct}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] font-semibold text-white/95 sm:mt-2 sm:text-xs">
          <span className="truncate">{usedLabel}</span>
          <span className="shrink-0">{limitLabel}</span>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-1 sm:mt-4 sm:gap-2">
        {isConnected ? (
          <Link
            href="/drive"
            className="inline-flex min-h-[36px] items-center justify-center rounded-full bg-white px-3 text-xs font-bold text-[#5B4AD1] transition hover:bg-[#F8FAFC] active:scale-[0.98] sm:min-h-[44px] sm:px-5 sm:text-sm"
          >
            Open Drive
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => connectDrive("/")}
            className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-[#5B4AD1] transition hover:bg-[#F8FAFC] active:scale-[0.98] sm:min-h-[44px] sm:gap-1.5 sm:px-5 sm:text-sm"
          >
            <Cloud className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            {needsReconnect ? "Reconnect" : "Connect"}
          </button>
        )}

        <Link
          href="/drive"
          aria-label="Open Multi-Account Google Drive Manager"
          className="flex min-h-[36px] items-center px-1 text-[11px] font-semibold tracking-widest text-white/85 transition hover:text-white sm:min-h-[44px] sm:px-2 sm:text-xs"
        >
          &gt;&gt;&gt;
        </Link>
      </div>
    </div>
  );
}
