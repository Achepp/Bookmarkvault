"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Copy,
  Download,
  ExternalLink,
  Folder as FolderIcon,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Share2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { DeleteBookmarkDialog } from "@/components/vault/delete-bookmark-dialog";
import { useVault } from "@/lib/data/vault-store";
import { copyTextToClipboard, shareBookmarkAsset } from "@/lib/share-actions";
import { formatBytes, formatShortDate } from "@/lib/utils";

export default function BookmarkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const {
    mode,
    loading,
    bookmarks,
    folders,
    updateBookmark,
    toggleFavorite,
    deleteBookmark,
    retryUpload,
    getLocalAssetUrl,
  } = useVault();

  const bookmark = bookmarks.find((b) => b.id === id) ?? null;

  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shared, setShared] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [editTitle, setEditTitle] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editFolderId, setEditFolderId] = useState("");
  const [editTagsText, setEditTagsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  useEffect(() => {
    if (!bookmark) return;
    setEditTitle(bookmark.title);
    setEditUrl(bookmark.url || "");
    setEditDesc(bookmark.description || "");
    setEditNotes(bookmark.notes || "");
    setEditFolderId(bookmark.folder_id || "");
    setEditTagsText(bookmark.tags.map((t) => t.name).join(", "));
  }, [bookmark]);

  useEffect(() => {
    if (!bookmark || bookmark.type === "link") {
      setAssetUrl(null);
      return;
    }

    let active = true;
    let objUrl: string | null = null;
    getLocalAssetUrl(bookmark).then((u) => {
      if (!active) {
        if (u && u.startsWith("blob:")) URL.revokeObjectURL(u);
        return;
      }
      if (u && u.startsWith("blob:")) objUrl = u;
      setAssetUrl(u);
    });

    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [bookmark, getLocalAssetUrl]);

  async function handleCopyUrl() {
    if (!bookmark?.url) return;
    const ok = await copyTextToClipboard(bookmark.url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setActionError("Could not copy URL to clipboard.");
    }
  }

  async function handleShareAsset() {
    if (!bookmark || bookmark.type === "link" || sharing) return;
    setSharing(true);
    setActionError(null);
    try {
      const result = await shareBookmarkAsset(bookmark, assetUrl);
      if (result === "shared" || result === "copied") {
        setShared(true);
        setTimeout(() => setShared(false), 1800);
      }
    } catch {
      setActionError("Could not share this item.");
    } finally {
      setSharing(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!bookmark) return;
    if (!editTitle.trim()) {
      setActionError("Title cannot be empty.");
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await updateBookmark(bookmark.id, {
        title: editTitle.trim(),
        url: bookmark.type === "link" ? editUrl.trim() : undefined,
        description: editDesc.trim() || null,
        notes: editNotes.trim() || null,
        folderId: editFolderId || null,
        tags: editTagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setEditing(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRetry(file?: File) {
    if (!bookmark) return;
    setRetrying(true);
    setActionError(null);
    try {
      await retryUpload(bookmark, file);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Retry failed.");
    } finally {
      setRetrying(false);
    }
  }

  if (!bookmark && !loading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl rounded-2xl border border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
          <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Bookmark not found
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            This bookmark may have been deleted or belongs to a different account.
          </p>
          <Link
            href="/browse"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white"
          >
            Back to Browse
          </Link>
        </div>
      </AppShell>
    );
  }

  if (!bookmark) {
    return (
      <AppShell>
        <div className="py-12 text-center text-sm font-semibold text-[#475569]">
          Loading bookmark details...
        </div>
      </AppShell>
    );
  }

  const downloadHref =
    mode === "supabase" && bookmark.drive_file_id
      ? `/api/drive/file/${bookmark.id}?download=1`
      : assetUrl || undefined;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-2">
          <Link
            href="/browse"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Back</span>
          </Link>

          <div className="flex items-center gap-1.5">
            {bookmark.type === "link" && bookmark.url && (
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                aria-label="Copy link"
                title={copied ? "Link copied" : "Copy link"}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#94A3B8]"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-[#15803D]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            )}
            {(bookmark.type === "image" || bookmark.type === "file") && (
              <button
                type="button"
                disabled={sharing}
                onClick={() => void handleShareAsset()}
                aria-label="Share file"
                title={shared ? "Shared" : "Share"}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] disabled:opacity-50 dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#94A3B8]"
              >
                {sharing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : shared ? (
                  <Check className="h-4 w-4 text-[#15803D]" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void toggleFavorite(bookmark.id)}
              aria-label={bookmark.is_favorite ? "Remove from favorites" : "Add to favorites"}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#475569] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#94A3B8]"
            >
              <Star
                className={`h-4 w-4 ${
                  bookmark.is_favorite ? "fill-[#F59E0B] text-[#F59E0B]" : ""
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-label="Edit bookmark"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#475569] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#94A3B8]"
            >
              {editing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Delete bookmark"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE4F0] bg-white text-[#DC2626] transition hover:bg-[#FEE2E2] dark:border-[#253352] dark:bg-[#131C2E] dark:text-[#FCA5A5]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Upload Failure Banner + Retry */}
        {bookmark.upload_status === "failed" && (
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEE2E2] p-4 dark:border-[#7F1D1D] dark:bg-[#7F1D1D]/30">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626] dark:text-[#FCA5A5]" />
              <div className="flex-1">
                <p className="text-sm font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                  Google Drive upload failed
                </p>
                <p className="mt-0.5 text-xs text-[#7F1D1D] dark:text-[#FECACA]">
                  {bookmark.latest_upload_job?.error_message ||
                    "Your metadata draft was preserved. Select the file again or retry."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {mode === "local-preview" ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void handleRetry()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#DC2626] px-3.5 text-xs font-bold text-white"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
                      Retry Upload
                    </button>
                  ) : (
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#DC2626] px-3.5 text-xs font-bold text-white">
                      <RefreshCw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
                      Select File &amp; Retry
                      <input
                        type="file"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleRetry(f);
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Card */}
        <div className="overflow-hidden rounded-2xl border border-[#DCE4F0] bg-white dark:border-[#253352] dark:bg-[#131C2E]">
          {/* Preview Area */}
          {bookmark.type === "image" && assetUrl ? (
            <div className="flex max-h-96 items-center justify-center bg-[#EEF3FA] p-4 dark:bg-[#0B1120]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetUrl}
                alt={bookmark.title}
                className="max-h-88 rounded-xl object-contain"
              />
            </div>
          ) : bookmark.type === "file" &&
            bookmark.mime_type === "application/pdf" &&
            assetUrl ? (
            <div className="h-96 w-full border-b border-[#DCE4F0] bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120]">
              <iframe
                src={assetUrl}
                title={`Preview of ${bookmark.title}`}
                className="h-full w-full"
              />
            </div>
          ) : bookmark.type === "link" && bookmark.thumbnail_reference ? (
            <div className="max-h-56 overflow-hidden border-b border-[#DCE4F0] bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bookmark.thumbnail_reference}
                alt={bookmark.title}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex items-center justify-center border-b border-[#DCE4F0] bg-[#EEF3FA] py-10 dark:border-[#253352] dark:bg-[#0B1120]">
              <FolderBadgeIcon variant={bookmark.type} size={68} />
            </div>
          )}

          <div className="p-5 sm:p-6">
            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                    Title
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3.5 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                  />
                </div>

                {bookmark.type === "link" && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                      URL
                    </label>
                    <input
                      type="text"
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3.5 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3.5 py-2.5 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                      Folder
                    </label>
                    <select
                      value={editFolderId}
                      onChange={(e) => setEditFolderId(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                    >
                      <option value="">Unfiled</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                      Tags (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={editTagsText}
                      onChange={(e) => setEditTagsText(e.target.value)}
                      placeholder="design, reading, docs"
                      className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3.5 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3.5 py-2.5 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                  />
                </div>

                {actionError && (
                  <p className="text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                    {actionError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-semibold dark:border-[#253352]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]">
                    {bookmark.type}
                  </span>
                  <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {bookmark.title}
                  </h1>
                  <p className="mt-1 break-all text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
                    {bookmark.type === "link"
                      ? bookmark.url
                      : [
                          bookmark.original_filename,
                          bookmark.mime_type,
                          bookmark.file_size ? formatBytes(bookmark.file_size) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                </div>

                {bookmark.description && (
                  <p className="text-sm leading-relaxed text-[#0F172A] dark:text-[#F8FAFC]">
                    {bookmark.description}
                  </p>
                )}

                {bookmark.notes && (
                  <div className="rounded-xl bg-[#F4F7FC] p-3.5 dark:bg-[#0B1120]">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                      Personal Notes
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[#0F172A] dark:text-[#F8FAFC]">
                      {bookmark.notes}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-[#475569] dark:bg-[#1B2740] dark:text-[#94A3B8]">
                    Saved {formatShortDate(bookmark.created_at)}
                  </span>

                  {bookmark.folder && (
                    <Link
                      href={`/folders/${bookmark.folder.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-[#0F172A] hover:text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#F8FAFC]"
                    >
                      <FolderIcon className="h-3.5 w-3.5 text-[#F59E0B]" />
                      {bookmark.folder.name}
                    </Link>
                  )}

                  {bookmark.tags.map((t) => (
                    <span
                      key={t.id}
                      className="rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]"
                    >
                      #{t.name}
                    </span>
                  ))}
                </div>

                {actionError && (
                  <p className="text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                    {actionError}
                  </p>
                )}

                {/* Primary Actions */}
                <div className="flex flex-wrap gap-2.5 pt-2">
                  {bookmark.type === "link" && bookmark.url && (
                    <>
                      <a
                        href={bookmark.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white transition hover:bg-[#174EB5]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Open Link
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl()}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F0] bg-white px-4 text-sm font-bold text-[#0F172A] hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                      >
                        {copied ? (
                          <>
                            <Check className="h-4 w-4 text-[#15803D]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            Copy URL
                          </>
                        )}
                      </button>
                    </>
                  )}

                  {bookmark.type !== "link" && downloadHref && (
                    <a
                      href={downloadHref}
                      download={bookmark.original_filename || "bookmark-file"}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white transition hover:bg-[#174EB5]"
                    >
                      <Download className="h-4 w-4" />
                      Download
                    </a>
                  )}

                  {bookmark.type !== "link" && (
                    <button
                      type="button"
                      disabled={sharing}
                      onClick={() => void handleShareAsset()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F0] bg-white px-4 text-sm font-bold text-[#0F172A] hover:bg-[#EEF3FA] disabled:opacity-50 dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                    >
                      {sharing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Sharing...
                        </>
                      ) : shared ? (
                        <>
                          <Check className="h-4 w-4 text-[#15803D]" />
                          Shared
                        </>
                      ) : (
                        <>
                          <Share2 className="h-4 w-4" />
                          Share
                        </>
                      )}
                    </button>
                  )}

                  {bookmark.type !== "link" && bookmark.drive_web_view_link && (
                    <a
                      href={bookmark.drive_web_view_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F0] bg-white px-4 text-sm font-bold text-[#0F172A] hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Open in Drive
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <DeleteBookmarkDialog
        bookmark={bookmark}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async (b, delDrive) => {
          await deleteBookmark(b.id, delDrive);
          router.push("/browse");
        }}
      />
    </AppShell>
  );
}
