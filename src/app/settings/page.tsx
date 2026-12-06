"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ChevronLeft,
  Cloud,
  CloudOff,
  ExternalLink,
  HelpCircle,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  Sun,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GoogleDriveGlyph } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import { formatBytes, getUserInitials } from "@/lib/utils";

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const {
    mode,
    loading,
    user,
    driveConnection,
    driveQuota,
    connectDrive,
    disconnectDrive,
    syncDrive,
    signOut,
    refresh,
  } = useVault();

  const [mounted, setMounted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  async function handleSyncDrive() {
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await syncDrive();
      setStatusMessage(
        res.imported > 0
          ? `Synced ${res.imported} new file(s) from Google Drive (${res.scanned} checked).`
          : `Google Drive is up to date (${res.scanned} file(s) checked).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to sync Google Drive.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    setStatusMessage(null);
    try {
      await disconnectDrive();
      setStatusMessage("Google Drive disconnected. Existing bookmark metadata remains in your library.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to disconnect Drive.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  const isConnected = driveConnection?.connection_status === "connected";
  const needsReconnect = driveConnection?.connection_status === "needs_reconnect";
  const initials = getUserInitials(user?.full_name, user?.email);

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Settings</span>
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Account &amp; Vault Settings
          </h1>
        </header>

        {/* Profile Card */}
        <section className="rounded-2xl border border-[#DCE4F0] bg-white p-5 dark:border-[#253352] dark:bg-[#131C2E]">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
            Account Profile
          </h2>
          <div className="mt-3 flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1D5FD6] text-base font-bold text-white">
              {user?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar_url}
                  alt={user.full_name || "User"}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {user?.full_name || "Bookmark Vault User"}
              </p>
              <p className="truncate text-sm text-[#475569] dark:text-[#94A3B8]">
                {user?.email || "Local Preview Session"}
              </p>
            </div>
            <span className="rounded-full bg-[#EEF3FA] px-3 py-1 text-xs font-bold text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]">
              {mode === "supabase" ? "Cloud Sync" : "Local Preview"}
            </span>
          </div>
        </section>

        {/* Google Drive Connection */}
        <section className="rounded-2xl border border-[#DCE4F0] bg-white p-5 dark:border-[#253352] dark:bg-[#131C2E]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF3FA] dark:bg-[#1B2740]">
                <GoogleDriveGlyph size={24} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Google Drive Storage
                </h2>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  Images and files are stored privately inside your Drive root folder `Bookmark Vault`.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void (isConnected && mode === "supabase" ? handleSyncDrive() : refresh())}
              aria-label="Sync or refresh Google Drive"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FA] disabled:opacity-50 dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="mt-4 rounded-xl bg-[#F4F7FC] p-4 dark:bg-[#0B1120]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                Connection Status
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  isConnected
                    ? "bg-[#DCFCE7] text-[#15803D] dark:bg-[#14532D]/40 dark:text-[#4ADE80]"
                    : needsReconnect
                    ? "bg-[#FEF3C7] text-[#B45309] dark:bg-[#78350F]/40 dark:text-[#FCD34D]"
                    : "bg-[#EEF3FA] text-[#475569] dark:bg-[#1B2740] dark:text-[#94A3B8]"
                }`}
              >
                {isConnected ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                {isConnected
                  ? "Connected"
                  : needsReconnect
                  ? "Needs Reconnect"
                  : "Disconnected"}
              </span>
            </div>

            {driveConnection?.google_account_email && (
              <p className="mt-2 text-xs text-[#0F172A] dark:text-[#F8FAFC]">
                Linked account: <strong>{driveConnection.google_account_email}</strong>
              </p>
            )}

            <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
              Folders: <code className="font-semibold">Bookmark Vault/Images</code> and{" "}
              <code className="font-semibold">Bookmark Vault/Files</code>
            </p>

            {driveQuota && (
              <p className="mt-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Storage tracked: {formatBytes(driveQuota.usedBytes)}
                {driveQuota.limitBytes ? ` of ${formatBytes(driveQuota.limitBytes)}` : ""}
              </p>
            )}
          </div>

          {statusMessage && (
            <p className="mt-3 rounded-xl bg-[#EEF3FA] px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] dark:bg-[#1B2740] dark:text-[#F8FAFC]">
              {statusMessage}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2.5">
            {!isConnected || needsReconnect ? (
              <button
                type="button"
                onClick={() => connectDrive("/settings")}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4AD1] px-4 text-sm font-bold text-white transition hover:bg-[#4E3DC2]"
              >
                <Cloud className="h-4 w-4" />
                {needsReconnect ? "Reconnect Google Drive" : "Connect Google Drive"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSyncDrive()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4AD1] px-4 text-sm font-bold text-white transition hover:bg-[#4E3DC2] disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
                  Sync Drive Files
                </button>
                <button
                  type="button"
                  onClick={() => connectDrive("/settings")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F0] px-4 text-sm font-bold text-[#0F172A] hover:bg-[#EEF3FA] dark:border-[#253352] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
                >
                  Reconnect
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisconnect()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 text-sm font-bold text-[#DC2626] dark:border-[#7F1D1D] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]"
                >
                  Disconnect Drive
                </button>
              </>
            )}

            <a
              href="https://myaccount.google.com/permissions"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#1D5FD6] hover:underline dark:text-[#60A5FA]"
            >
              Revoke in Google Account
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>

        {/* Appearance / Theme */}
        <section className="rounded-2xl border border-[#DCE4F0] bg-white p-5 dark:border-[#253352] dark:bg-[#131C2E]">
          <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Appearance
          </h2>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
            Choose Light, Dark, or match your system preference.
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: "light", label: "Light", icon: Sun },
                { id: "dark", label: "Dark", icon: Moon },
                { id: "system", label: "System", icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mounted && theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  aria-pressed={active}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                    active
                      ? "border-[#1D5FD6] bg-[#EEF3FA] text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#60A5FA]"
                      : "border-[#DCE4F0] bg-white text-[#475569] hover:bg-[#F4F7FC] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#94A3B8]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Help, Privacy & Sign Out */}
        <section className="divide-y divide-[#DCE4F0] overflow-hidden rounded-2xl border border-[#DCE4F0] bg-white dark:divide-[#253352] dark:border-[#253352] dark:bg-[#131C2E]">
          <Link
            href="/help"
            className="flex min-h-[52px] items-center justify-between px-5 text-sm font-bold text-[#0F172A] hover:bg-[#F4F7FC] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
          >
            <span className="flex items-center gap-3">
              <HelpCircle className="h-4 w-4 text-[#1D5FD6]" />
              Help &amp; Share Target Guide
            </span>
          </Link>
          <Link
            href="/privacy"
            className="flex min-h-[52px] items-center justify-between px-5 text-sm font-bold text-[#0F172A] hover:bg-[#F4F7FC] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
          >
            <span className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-[#15803D]" />
              Privacy Policy &amp; Drive Scope
            </span>
          </Link>
          <Link
            href="/terms"
            className="flex min-h-[52px] items-center justify-between px-5 text-sm font-bold text-[#0F172A] hover:bg-[#F4F7FC] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
          >
            <span className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-[#5B4AD1]" />
              Terms of Service
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex min-h-[52px] w-full items-center gap-3 px-5 text-left text-sm font-bold text-[#DC2626] hover:bg-[#FEE2E2]/50 dark:text-[#FCA5A5] dark:hover:bg-[#7F1D1D]/20"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </section>
      </div>
    </AppShell>
  );
}
