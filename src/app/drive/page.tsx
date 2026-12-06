"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GoogleDriveGlyph } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import { copyTextToClipboard } from "@/lib/share-actions";
import { formatBytes, formatShortDate } from "@/lib/utils";
import type { DriveStorageQuota } from "@/types/bookmark";

interface DriveAccount {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  source: "db" | "cookie" | "primary";
  quota: DriveStorageQuota | null;
}

interface ExplorerItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  size: number | null;
  webViewLink: string | null;
  iconLink: string | null;
  thumbnailLink: string | null;
  createdTime: string | null;
  modifiedTime: string | null;
  parents: string[];
  accountId: string;
  accountEmail: string;
}

interface BreadcrumbNode {
  id: string;
  name: string;
}

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "json",
  "csv",
  "log",
  "xml",
  "yaml",
  "yml",
  "js",
  "jsx",
  "ts",
  "tsx",
  "html",
  "css",
  "scss",
  "sql",
  "env",
  "ini",
]);

function isEditableTextItem(item: ExplorerItem): boolean {
  if (item.isFolder) return false;
  if (
    item.mimeType.startsWith("text/") ||
    item.mimeType === "application/json" ||
    item.mimeType === "application/xml" ||
    item.mimeType === "application/javascript"
  ) {
    return true;
  }
  const ext = item.name.split(".").pop()?.toLowerCase() || "";
  return TEXT_EXTENSIONS.has(ext);
}

function isGoogleWorkspaceItem(item: ExplorerItem): boolean {
  return item.mimeType.startsWith("application/vnd.google-apps.") && !item.isFolder;
}

function renderItemIcon(item: ExplorerItem) {
  if (item.isFolder) {
    return <Folder className="h-5 w-5 fill-[#F59E0B]/20 text-[#F59E0B]" />;
  }
  if (item.mimeType.startsWith("image/")) {
    return <ImageIcon className="h-5 w-5 text-[#0EA5E9]" />;
  }
  if (
    item.mimeType.includes("spreadsheet") ||
    item.mimeType === "text/csv" ||
    item.name.toLowerCase().endsWith(".xlsx")
  ) {
    return <FileSpreadsheet className="h-5 w-5 text-[#15803D]" />;
  }
  if (isEditableTextItem(item)) {
    return <FileCode2 className="h-5 w-5 text-[#5B4AD1]" />;
  }
  return <FileText className="h-5 w-5 text-[#1D5FD6]" />;
}

function DriveExplorerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mode, loading: authLoading } = useVault();

  const [accounts, setAccounts] = useState<DriveAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([
    { id: "root", name: "My Drive" },
  ]);

  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");

  const [items, setItems] = useState<ExplorerItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState<string | null>(
    searchParams.get("drive_error")
  );
  const [notice, setNotice] = useState<string | null>(
    searchParams.get("drive_added") === "1"
      ? "Akun Google Drive berhasil ditambahkan."
      : null
  );

  // Folder creation & upload
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  // Viewer / Editor Modal
  const [activeItem, setActiveItem] = useState<ExplorerItem | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [textContent, setTextContent] = useState<string>("");
  const [textLoading, setTextLoading] = useState(false);
  const [textDirty, setTextDirty] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [sharingItem, setSharingItem] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);

  useEffect(() => {
    if (!authLoading && mode === "unauthenticated") {
      router.replace("/login?next=/drive");
    }
  }, [authLoading, mode, router]);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const res = await fetch("/api/drive/accounts", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
        setSelectedAccountId((prev) => {
          if (prev !== "all" && !data.accounts.some((a: DriveAccount) => a.id === prev)) {
            return data.accounts.length === 1 ? data.accounts[0].id : "all";
          }
          if (data.accounts.length === 1 && prev === "all") {
            return data.accounts[0].id;
          }
          return prev;
        });
      }
    } catch {
      setError("Gagal memuat daftar akun Google Drive.");
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id || "root";

  const loadFiles = useCallback(
    async (opts?: { pageToken?: string; append?: boolean }) => {
      if (accounts.length === 0) {
        setItems([]);
        setNextPageToken(null);
        return;
      }

      if (opts?.append) {
        setLoadingMore(true);
      } else {
        setItemsLoading(true);
        setError(null);
      }

      try {
        const params = new URLSearchParams({
          accountId: selectedAccountId,
          folderId: currentFolderId,
        });
        if (activeQuery) params.set("q", activeQuery);
        if (opts?.pageToken) params.set("pageToken", opts.pageToken);

        const res = await fetch(`/api/drive/explorer/files?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal membaca isi Google Drive.");
        }

        const nextItems: ExplorerItem[] = Array.isArray(data.items) ? data.items : [];
        setItems((prev) => (opts?.append ? [...prev, ...nextItems] : nextItems));
        setNextPageToken(data.nextPageToken || null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Gagal membaca isi Google Drive."
        );
      } finally {
        setItemsLoading(false);
        setLoadingMore(false);
      }
    },
    [accounts.length, selectedAccountId, currentFolderId, activeQuery]
  );

  useEffect(() => {
    if (!accountsLoading) {
      void loadFiles();
    }
  }, [accountsLoading, loadFiles]);

  function handleSelectAccount(accountId: string) {
    setSelectedAccountId(accountId);
    setBreadcrumbs([{ id: "root", name: "My Drive" }]);
    setActiveQuery("");
    setSearchInput("");
    setCreatingFolder(false);
  }

  function handleOpenFolder(folder: ExplorerItem) {
    setActiveQuery("");
    setSearchInput("");
    if (selectedAccountId === "all") {
      setSelectedAccountId(folder.accountId);
      setBreadcrumbs([
        { id: "root", name: "My Drive" },
        { id: folder.id, name: folder.name },
      ]);
      return;
    }
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  }

  function handleBreadcrumbClick(index: number) {
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  }

  async function handleRemoveAccount(account: DriveAccount) {
    if (
      !window.confirm(
        `Lepas akun ${account.email} dari aplikasi ini? File asli di Google Drive tidak akan terhapus.`
      )
    ) {
      return;
    }
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/drive/accounts?accountId=${encodeURIComponent(account.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal melepas akun.");
      }
      setNotice(`Akun ${account.email} dilepas.`);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal melepas akun.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (selectedAccountId === "all" || !newFolderName.trim()) return;
    setBusyAction(true);
    setError(null);
    try {
      const res = await fetch("/api/drive/explorer/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_folder",
          accountId: selectedAccountId,
          parentId: currentFolderId,
          name: newFolderName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Gagal membuat folder.");
      }
      setNewFolderName("");
      setCreatingFolder(false);
      setNotice(`Folder "${data.item.name}" dibuat di Google Drive.`);
      await loadFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat folder.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleUploadFile(file: File) {
    if (selectedAccountId === "all") return;
    setBusyAction(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("accountId", selectedAccountId);
      fd.append("parentId", currentFolderId);
      fd.append("file", file);

      const res = await fetch("/api/drive/explorer/files", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Gagal meng-upload file ke Google Drive.");
      }
      setNotice(`"${data.item.name}" berhasil disimpan ke Google Drive.`);
      await loadFiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal meng-upload file ke Google Drive."
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function openItemModal(item: ExplorerItem) {
    setActiveItem(item);
    setRenaming(false);
    setRenameValue(item.name);
    setConfirmTrash(false);
    setTextContent("");
    setTextDirty(false);
    setSharedFeedback(false);

    if (isEditableTextItem(item)) {
      setTextLoading(true);
      try {
        const res = await fetch(
          `/api/drive/explorer/file/${encodeURIComponent(item.id)}?accountId=${encodeURIComponent(
            item.accountId
          )}&mode=text`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (res.ok && typeof data.content === "string") {
          setTextContent(data.content);
        } else {
          setError(data.error || "Gagal membaca isi teks.");
        }
      } catch {
        setError("Gagal membaca isi file teks dari Google Drive.");
      } finally {
        setTextLoading(false);
      }
    }
  }

  async function handleRenameActiveItem() {
    if (!activeItem || !renameValue.trim() || renameValue.trim() === activeItem.name) {
      setRenaming(false);
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/drive/explorer/file/${encodeURIComponent(activeItem.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: activeItem.accountId,
            name: renameValue.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Gagal mengubah nama file.");
      }
      setActiveItem(data.item);
      setItems((prev) =>
        prev.map((i) => (i.id === data.item.id ? data.item : i))
      );
      setRenaming(false);
      setNotice(`Nama diubah menjadi "${data.item.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah nama file.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleSaveTextContent() {
    if (!activeItem) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/drive/explorer/file/${encodeURIComponent(activeItem.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: activeItem.accountId,
            content: textContent,
            mimeType: activeItem.mimeType || "text/plain; charset=utf-8",
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Gagal menyimpan perubahan ke Google Drive.");
      }
      setActiveItem(data.item);
      setItems((prev) =>
        prev.map((i) => (i.id === data.item.id ? data.item : i))
      );
      setTextDirty(false);
      setNotice(`Perubahan "${data.item.name}" tersimpan ke Google Drive.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan perubahan ke Google Drive."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleTrashActiveItem() {
    if (!activeItem) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/drive/explorer/file/${encodeURIComponent(activeItem.id)}?accountId=${encodeURIComponent(
          activeItem.accountId
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal memindahkan file ke Trash.");
      }
      setItems((prev) => prev.filter((i) => i.id !== activeItem.id));
      setNotice(`"${activeItem.name}" dipindahkan ke Trash Google Drive.`);
      setActiveItem(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memindahkan file ke Trash."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleShareActiveItem() {
    if (!activeItem || sharingItem) return;
    setSharingItem(true);
    try {
      const streamUrl = `/api/drive/explorer/file/${encodeURIComponent(
        activeItem.id
      )}?accountId=${encodeURIComponent(activeItem.accountId)}&mode=stream`;
      const fallbackUrl = activeItem.webViewLink || window.location.href;

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        if (!isGoogleWorkspaceItem(activeItem) && typeof navigator.canShare === "function") {
          try {
            const res = await fetch(streamUrl);
            if (res.ok) {
              const blob = await res.blob();
              const file = new File([blob], activeItem.name, {
                type: blob.type || activeItem.mimeType || "application/octet-stream",
              });
              if (navigator.canShare({ files: [file] })) {
                await navigator.share({ title: activeItem.name, files: [file] });
                setSharedFeedback(true);
                setTimeout(() => setSharedFeedback(false), 1800);
                return;
              }
            }
          } catch {
            // Fall back to sharing link
          }
        }

        await navigator.share({ title: activeItem.name, url: fallbackUrl });
        setSharedFeedback(true);
        setTimeout(() => setSharedFeedback(false), 1800);
        return;
      }

      await copyTextToClipboard(fallbackUrl);
      setSharedFeedback(true);
      setTimeout(() => setSharedFeedback(false), 1800);
    } catch {
      // Cancelled share or unsupported
    } finally {
      setSharingItem(false);
    }
  }

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId]
  );

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
            >
              <ChevronLeft className="h-5 w-5" />
              <span>Home · G Drive</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void loadAccounts();
                void loadFiles();
              }}
              aria-label="Refresh Drive"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#475569] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#94A3B8]"
            >
              <RefreshCw
                className={`h-4 w-4 ${itemsLoading || accountsLoading ? "animate-spin" : ""}`}
              />
            </button>
            <a
              href="/api/drive/accounts/connect?next=/drive"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#5B4AD1] px-4 text-xs font-bold text-white transition hover:bg-[#4E3DC2] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Akun</span>
            </a>
          </div>
        </header>

        {/* Notices / Errors */}
        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-3 text-xs font-semibold text-[#15803D] dark:border-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Close notice"
              className="rounded-lg p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-semibold text-[#DC2626] dark:border-[#7F1D1D] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Close error"
              className="rounded-lg p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Accounts Strip */}
        {!accountsLoading && accounts.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF3FA] dark:bg-[#1B2740]">
              <GoogleDriveGlyph size={30} />
            </div>
            <h1 className="mt-4 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Kelola Multi-Akun Google Drive
            </h1>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#475569] dark:text-[#94A3B8]">
              Hubungkan satu atau lebih akun Google Drive untuk membaca, mengedit, meng-upload, dan mencari file langsung tanpa menyimpan daftar file ke Supabase.
            </p>
            <a
              href="/api/drive/accounts/connect?next=/drive"
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#5B4AD1] px-5 text-sm font-bold text-white transition hover:bg-[#4E3DC2]"
            >
              <Cloud className="h-4 w-4" />
              Hubungkan Akun Google Drive
            </a>
          </div>
        ) : (
          <>
            <section aria-label="Connected Google Drive accounts">
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {accounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleSelectAccount("all")}
                    className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
                      selectedAccountId === "all"
                        ? "border-[#5B4AD1] bg-[#5B4AD1] text-white"
                        : "border-[#DCE4F0] bg-white text-[#0F172A] hover:border-[#5B4AD1]/40 dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                    }`}
                  >
                    <GoogleDriveGlyph size={16} />
                    <span>Semua Akun ({accounts.length})</span>
                  </button>
                )}

                {accounts.map((acc) => {
                  const active = selectedAccountId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border pl-3 pr-1.5 py-1.5 transition ${
                        active
                          ? "border-[#1D5FD6] bg-[#1D5FD6] text-white"
                          : "border-[#DCE4F0] bg-white text-[#0F172A] hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectAccount(acc.id)}
                        className="flex items-center gap-2 text-left"
                      >
                        <GoogleDriveGlyph size={16} />
                        <div>
                          <p className="max-w-[170px] truncate text-xs font-bold leading-tight">
                            {acc.email}
                          </p>
                          <p
                            className={`text-[10px] font-medium leading-tight ${
                              active
                                ? "text-white/85"
                                : "text-[#475569] dark:text-[#94A3B8]"
                            }`}
                          >
                            {acc.quota
                              ? `${formatBytes(acc.quota.usedBytes)}${
                                  acc.quota.limitBytes
                                    ? ` / ${formatBytes(acc.quota.limitBytes)}`
                                    : ""
                                }`
                              : "Connected"}
                          </p>
                        </div>
                      </button>

                      {acc.source !== "primary" && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleRemoveAccount(acc)}
                          aria-label={`Lepas ${acc.email}`}
                          title={`Lepas ${acc.email}`}
                          className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                            active
                              ? "text-white/80 hover:bg-white/20 hover:text-white"
                              : "text-[#64748B] hover:bg-[#FEE2E2] hover:text-[#DC2626] dark:text-[#94A3B8]"
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Search & Folder Toolbar */}
            <section className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setActiveQuery(searchInput.trim());
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1D5FD6]" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (!e.target.value.trim() && activeQuery) {
                        setActiveQuery("");
                      }
                    }}
                    placeholder={
                      selectedAccountId === "all"
                        ? "Cari file di semua akun Google Drive..."
                        : `Cari di ${activeAccount?.email || "Drive"}...`
                    }
                    className="min-h-[46px] w-full rounded-2xl border border-[#DCE4F0] bg-white pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D5FD6] focus:outline-none dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[46px] shrink-0 rounded-2xl bg-[#1D5FD6] px-4 text-xs font-bold text-white transition hover:bg-[#174EB5] sm:text-sm"
                >
                  Cari
                </button>
              </form>

              {selectedAccountId !== "all" && !activeQuery && (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {/* Breadcrumbs */}
                  <nav
                    aria-label="Drive folder path"
                    className="flex flex-wrap items-center gap-1 text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    {breadcrumbs.map((crumb, idx) => {
                      const isLast = idx === breadcrumbs.length - 1;
                      return (
                        <React.Fragment key={`${crumb.id}-${idx}`}>
                          {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
                          <button
                            type="button"
                            disabled={isLast}
                            onClick={() => handleBreadcrumbClick(idx)}
                            className={`max-w-[150px] truncate rounded-lg px-2 py-1 ${
                              isLast
                                ? "text-[#0F172A] dark:text-[#F8FAFC]"
                                : "hover:bg-[#EEF3FA] hover:text-[#1D5FD6] dark:hover:bg-[#1B2740]"
                            }`}
                          >
                            {crumb.name}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </nav>

                  {/* Create Folder + Upload */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => setCreatingFolder((v) => !v)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F0] bg-white px-3 text-xs font-bold text-[#0F172A] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                    >
                      <FolderPlus className="h-4 w-4 text-[#F59E0B]" />
                      New Folder
                    </button>

                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#1D5FD6] px-3.5 text-xs font-bold text-white transition hover:bg-[#174EB5]">
                      {busyAction ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Upload
                      <input
                        type="file"
                        disabled={busyAction}
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void handleUploadFile(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}

              {creatingFolder && selectedAccountId !== "all" && (
                <form
                  onSubmit={handleCreateFolder}
                  className="flex items-center gap-2 rounded-2xl border border-[#DCE4F0] bg-white p-3 dark:border-[#253352] dark:bg-[#131C2E]"
                >
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Nama folder baru di Google Drive..."
                    autoFocus
                    className="min-h-[40px] flex-1 rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !newFolderName.trim()}
                    className="min-h-[40px] rounded-xl bg-[#1D5FD6] px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Buat
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingFolder(false)}
                    className="min-h-[40px] rounded-xl border border-[#DCE4F0] px-3 text-xs font-semibold dark:border-[#253352]"
                  >
                    Batal
                  </button>
                </form>
              )}
            </section>

            {/* Files List */}
            <section aria-label="Google Drive items">
              {itemsLoading ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE4F0] bg-white py-12 text-center dark:border-[#253352] dark:bg-[#131C2E]">
                  <Loader2 className="h-7 w-7 animate-spin text-[#1D5FD6]" />
                  <p className="mt-2.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Membaca langsung dari Google Drive...
                  </p>
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
                  <p className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {activeQuery
                      ? `Tidak ada file yang cocok dengan "${activeQuery}".`
                      : "Folder ini masih kosong."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item) => (
                    <button
                      key={`${item.accountId}:${item.id}`}
                      type="button"
                      onClick={() =>
                        item.isFolder
                          ? handleOpenFolder(item)
                          : void openItemModal(item)
                      }
                      className="flex w-full items-center gap-3 rounded-2xl border border-[#DCE4F0] bg-white p-3.5 text-left transition hover:border-[#1D5FD6]/40 active:scale-[0.995] dark:border-[#253352] dark:bg-[#131C2E]"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FA] dark:bg-[#1B2740]">
                        {renderItemIcon(item)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                          <span>{item.isFolder ? "Folder" : formatBytes(item.size)}</span>
                          {item.modifiedTime && (
                            <span>· {formatShortDate(item.modifiedTime)}</span>
                          )}
                          {(selectedAccountId === "all" || accounts.length > 1) && (
                            <span className="rounded-md bg-[#EEF3FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]">
                              {item.accountEmail}
                            </span>
                          )}
                        </div>
                      </div>

                      {item.isFolder && (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B]" />
                      )}
                    </button>
                  ))}

                  {nextPageToken && selectedAccountId !== "all" && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() =>
                          void loadFiles({ pageToken: nextPageToken, append: true })
                        }
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#DCE4F0] bg-white px-5 text-xs font-bold text-[#1D5FD6] hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#60A5FA]"
                      >
                        {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Muat lebih banyak
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* File Viewer / Editor Modal */}
      {activeItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.name}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
        >
          <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] border border-[#DCE4F0] bg-white shadow-2xl sm:rounded-[24px] dark:border-[#253352] dark:bg-[#131C2E]">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-2 border-b border-[#DCE4F0] p-4 dark:border-[#253352]">
              <div className="min-w-0 flex-1">
                {renaming ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="min-h-[38px] flex-1 rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3 text-sm font-bold dark:border-[#253352] dark:bg-[#0B1120]"
                    />
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void handleRenameActiveItem()}
                      className="min-h-[38px] rounded-xl bg-[#1D5FD6] px-3 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenaming(false)}
                      className="min-h-[38px] rounded-xl border border-[#DCE4F0] px-2.5 text-xs font-semibold dark:border-[#253352]"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {activeItem.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setRenameValue(activeItem.name);
                          setRenaming(true);
                        }}
                        aria-label="Rename file"
                        title="Rename"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#475569] dark:text-[#94A3B8]">
                      {activeItem.accountEmail} · {formatBytes(activeItem.size)}
                    </p>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="Close viewer"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Preview / Editor Body */}
            <div className="flex-1 overflow-y-auto bg-[#F4F7FC] p-4 dark:bg-[#0B1120]">
              {activeItem.mimeType.startsWith("image/") ? (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/drive/explorer/file/${encodeURIComponent(
                      activeItem.id
                    )}?accountId=${encodeURIComponent(activeItem.accountId)}&mode=stream`}
                    alt={activeItem.name}
                    className="max-h-[55dvh] rounded-xl object-contain"
                  />
                </div>
              ) : activeItem.mimeType === "application/pdf" ? (
                <iframe
                  src={`/api/drive/explorer/file/${encodeURIComponent(
                    activeItem.id
                  )}?accountId=${encodeURIComponent(activeItem.accountId)}&mode=stream`}
                  title={activeItem.name}
                  className="h-[55dvh] w-full rounded-xl border border-[#DCE4F0] bg-white dark:border-[#253352]"
                />
              ) : isEditableTextItem(activeItem) ? (
                textLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-[#1D5FD6]" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <textarea
                      rows={12}
                      value={textContent}
                      onChange={(e) => {
                        setTextContent(e.target.value);
                        setTextDirty(true);
                      }}
                      className="w-full rounded-xl border border-[#DCE4F0] bg-white p-3.5 font-mono text-xs leading-relaxed text-[#0F172A] focus:border-[#1D5FD6] focus:outline-none dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingEdit || !textDirty}
                        onClick={() => void handleSaveTextContent()}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D5FD6] px-4 text-xs font-bold text-white transition hover:bg-[#174EB5] disabled:opacity-50"
                      >
                        {savingEdit ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Save to Drive
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <iframe
                  src={`https://drive.google.com/file/d/${encodeURIComponent(
                    activeItem.id
                  )}/preview`}
                  title={activeItem.name}
                  className="h-[55dvh] w-full rounded-xl border border-[#DCE4F0] bg-white dark:border-[#253352]"
                />
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE4F0] p-3.5 dark:border-[#253352]">
              <div className="flex flex-wrap items-center gap-2">
                {!isGoogleWorkspaceItem(activeItem) && (
                  <a
                    href={`/api/drive/explorer/file/${encodeURIComponent(
                      activeItem.id
                    )}?accountId=${encodeURIComponent(activeItem.accountId)}&mode=download`}
                    download={activeItem.name}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D5FD6] px-3.5 text-xs font-bold text-white hover:bg-[#174EB5]"
                  >
                    <Download className="h-4 w-4" />
                    Download
                  </a>
                )}

                <button
                  type="button"
                  disabled={sharingItem}
                  onClick={() => void handleShareActiveItem()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-xs font-bold text-[#0F172A] hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                >
                  {sharingItem ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : sharedFeedback ? (
                    <Check className="h-4 w-4 text-[#15803D]" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                  {sharedFeedback ? "Shared" : "Share"}
                </button>

                {activeItem.webViewLink && (
                  <a
                    href={activeItem.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-xs font-bold text-[#0F172A] hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open in Drive
                  </a>
                )}
              </div>

              {confirmTrash ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleTrashActiveItem()}
                    className="min-h-[40px] rounded-xl bg-[#DC2626] px-3 text-xs font-bold text-white"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmTrash(false)}
                    className="min-h-[40px] rounded-xl border border-[#DCE4F0] px-2.5 text-xs font-semibold dark:border-[#253352]"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmTrash(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3 text-xs font-bold text-[#DC2626] dark:border-[#7F1D1D] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]"
                >
                  <Trash2 className="h-4 w-4" />
                  Trash
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function DrivePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F4F7FC] dark:bg-[#0B1120]" />}>
      <DriveExplorerContent />
    </Suspense>
  );
}
