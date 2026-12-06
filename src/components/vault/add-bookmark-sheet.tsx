"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  FileText,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  Star,
  Upload,
  X,
} from "lucide-react";
import { useVault } from "@/lib/data/vault-store";
import type { BookmarkType } from "@/types/bookmark";
import { formatBytes } from "@/lib/utils";

export function AddBookmarkForm({
  initialType = "link",
  initialUrl = "",
  initialTitle = "",
  initialNotes = "",
  initialFile = null,
  onSuccess,
  onCancel,
}: {
  initialType?: BookmarkType;
  initialUrl?: string;
  initialTitle?: string;
  initialNotes?: string;
  initialFile?: File | null;
  onSuccess?: (createdId: string) => void;
  onCancel?: () => void;
}) {
  const { folders, createLink, uploadAsset, createFolder, mode, driveConnection } = useVault();

  const [tab, setTab] = useState<BookmarkType>(initialType);
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState(initialNotes);
  const [folderId, setFolderId] = useState<string>("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);

  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  useEffect(() => {
    setTab(initialType);
  }, [initialType]);

  useEffect(() => {
    if (!selectedFile) {
      setFilePreviewUrl(null);
      return;
    }
    if (selectedFile.type.startsWith("image/")) {
      const objUrl = URL.createObjectURL(selectedFile);
      setFilePreviewUrl(objUrl);
      return () => URL.revokeObjectURL(objUrl);
    }
    setFilePreviewUrl(null);
  }, [selectedFile]);

  function addTagFromInput() {
    const clean = tagInput.trim().replace(/^#/, "");
    if (!clean) return;
    if (!tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  }

  async function handleFetchMetadata() {
    if (!url.trim()) {
      setError("Enter a URL first to preview metadata.");
      return;
    }
    setError(null);
    setMetaNotice(null);
    setFetchingMeta(true);
    try {
      const res = await fetch("/api/metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid URL.");
        return;
      }
      setUrl(data.url || url);
      if (!title.trim() || title === url) setTitle(data.title || "");
      if (!description.trim() && data.description) setDescription(data.description);
      if (data.image) setThumbnailUrl(data.image);
      if (data.warning) setMetaNotice(data.warning);
    } catch {
      setMetaNotice("Could not reach site metadata; you can still save with a custom title.");
    } finally {
      setFetchingMeta(false);
    }
  }

  async function handleInlineCreateFolder() {
    if (!newFolderName.trim()) return;
    try {
      const created = await createFolder(newFolderName.trim());
      setFolderId(created.id);
      setNewFolderName("");
      setCreatingFolder(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create folder.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (tab === "link") {
      if (!url.trim()) {
        setError("URL is required.");
        return;
      }
      setSubmitting(true);
      setUploadStage("Saving link metadata...");
      try {
        const created = await createLink({
          url: url.trim(),
          title: title.trim() || undefined,
          description: description.trim() || null,
          notes: notes.trim() || null,
          folderId: folderId || null,
          tags,
          isFavorite,
          thumbnailReference: thumbnailUrl,
          sourceUrl: url.trim(),
        });
        onSuccess?.(created.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save link.");
      } finally {
        setSubmitting(false);
        setUploadStage(null);
      }
      return;
    }

    if (!selectedFile) {
      setError(`Please select a${tab === "image" ? "n image" : " file"} to upload.`);
      return;
    }

    if (mode === "supabase" && driveConnection?.connection_status !== "connected") {
      setError("Connect your Google Drive in Settings before uploading images or files.");
      return;
    }

    setSubmitting(true);
    setUploadStage(
      mode === "supabase"
        ? "Uploading file to Google Drive..."
        : "Saving file to local device library..."
    );
    try {
      const created = await uploadAsset({
        type: tab,
        file: selectedFile,
        title: title.trim() || selectedFile.name,
        description: description.trim() || null,
        notes: notes.trim() || null,
        folderId: folderId || null,
        tags,
        isFavorite,
      });
      onSuccess?.(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSubmitting(false);
      setUploadStage(null);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Type Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Bookmark type"
        className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#EEF3FA] p-1.5 dark:bg-[#1B2740]"
      >
        {(
          [
            { id: "link", label: "Link", icon: <Globe className="h-4 w-4" /> },
            { id: "image", label: "Image", icon: <ImageIcon className="h-4 w-4" /> },
            { id: "file", label: "File", icon: <FileText className="h-4 w-4" /> },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${
                active
                  ? "bg-white text-[#1D5FD6] shadow-sm dark:bg-[#131C2E] dark:text-[#60A5FA]"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "link" ? (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="bookmark-url"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
            >
              Website URL *
            </label>
            <div className="flex gap-2">
              <input
                id="bookmark-url"
                type="text"
                inputMode="url"
                placeholder="https://developer.mozilla.org"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={() => {
                  if (url.trim() && !title.trim()) void handleFetchMetadata();
                }}
                className="min-h-[44px] flex-1 rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
              />
              <button
                type="button"
                onClick={handleFetchMetadata}
                disabled={fetchingMeta}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#EEF3FA] px-3.5 text-xs font-bold text-[#1D5FD6] transition hover:bg-[#DCE4F0] dark:bg-[#1B2740] dark:text-[#60A5FA]"
              >
                {fetchingMeta ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Globe className="h-4 w-4" />
                )}
                Fetch Info
              </button>
            </div>
          </div>

          {thumbnailUrl && (
            <div className="overflow-hidden rounded-xl border border-[#DCE4F0] bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#1B2740]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbnailUrl}
                alt="Link preview"
                className="max-h-40 w-full object-cover"
              />
            </div>
          )}

          {metaNotice && (
            <p className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#B45309] dark:bg-[#78350F]/40 dark:text-[#FCD34D]">
              {metaNotice}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
              {tab === "image" ? "Select Image (JPG, PNG, WEBP, GIF)" : "Select Document or File"}
            </span>
            <div className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#DCE4F0] bg-[#F4F7FC] p-5 text-center transition hover:border-[#1D5FD6] dark:border-[#253352] dark:bg-[#0B1120]">
              <input
                type="file"
                accept={
                  tab === "image"
                    ? "image/jpeg,image/png,image/webp,image/gif"
                    : ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.json,.zip,image/*"
                }
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setSelectedFile(f);
                  if (f && !title.trim()) {
                    setTitle(f.name.replace(/\.[^/.]+$/, ""));
                  }
                }}
                className="sr-only"
              />
              {filePreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={filePreviewUrl}
                  alt="Selected preview"
                  className="mb-3 max-h-40 rounded-xl object-contain"
                />
              ) : (
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF3FA] text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#60A5FA]">
                  <Upload className="h-5 w-5" />
                </div>
              )}

              {selectedFile ? (
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    {formatBytes(selectedFile.size)} · {selectedFile.type || "Unknown MIME"}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Tap to choose a {tab === "image" ? "photo" : "file"}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                    Max 25 MB per upload. Stored privately in your Drive.
                  </p>
                </div>
              )}
            </div>
          </label>
        </div>
      )}

      {/* Title */}
      <div>
        <label
          htmlFor="bookmark-title"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
        >
          Title
        </label>
        <input
          id="bookmark-title"
          type="text"
          placeholder={tab === "link" ? "Optional custom title" : "Item title"}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
        />
      </div>

      {/* Description */}
      {tab === "link" && (
        <div>
          <label
            htmlFor="bookmark-desc"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
          >
            Description
          </label>
          <textarea
            id="bookmark-desc"
            rows={2}
            placeholder="Short summary from the page or your own description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[#DCE4F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
          />
        </div>
      )}

      {/* Folder + Favorite */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="bookmark-folder"
              className="text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
            >
              Folder
            </label>
            <button
              type="button"
              onClick={() => setCreatingFolder((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D5FD6] hover:underline dark:text-[#60A5FA]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          {creatingFolder ? (
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Folder name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#DCE4F0] bg-white px-3 text-sm text-[#0F172A] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
              />
              <button
                type="button"
                onClick={handleInlineCreateFolder}
                className="min-h-[44px] rounded-xl bg-[#1D5FD6] px-3 text-xs font-bold text-white"
              >
                Add
              </button>
            </div>
          ) : (
            <select
              id="bookmark-folder"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-white px-3 text-sm text-[#0F172A] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
            >
              <option value="">Unfiled</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => setIsFavorite((v) => !v)}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-bold transition ${
              isFavorite
                ? "border-[#F59E0B] bg-[#FEF3C7] text-[#B45309] dark:bg-[#78350F]/40 dark:text-[#FCD34D]"
                : "border-[#DCE4F0] bg-white text-[#475569] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#94A3B8]"
            }`}
          >
            <Star className={`h-4 w-4 ${isFavorite ? "fill-current" : ""}`} />
            {isFavorite ? "Marked as Favorite" : "Add to Favorites"}
          </button>
        </div>
      </div>

      {/* Tags */}
      <div>
        <label
          htmlFor="bookmark-tags"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
        >
          Tags
        </label>
        <div className="flex gap-2">
          <input
            id="bookmark-tags"
            type="text"
            placeholder="Add tag and press Enter (e.g. research)"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTagFromInput();
              }
            }}
            className="min-h-[44px] flex-1 rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
          />
          <button
            type="button"
            onClick={addTagFromInput}
            className="min-h-[44px] rounded-xl bg-[#EEF3FA] px-3.5 text-xs font-bold text-[#0F172A] hover:bg-[#DCE4F0] dark:bg-[#1B2740] dark:text-[#F8FAFC]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-xs font-semibold text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]"
              >
                #{t}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((item) => item !== t))}
                  aria-label={`Remove tag ${t}`}
                  className="ml-0.5 rounded hover:text-[#DC2626]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Notes */}
      <div>
        <label
          htmlFor="bookmark-notes"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
        >
          Notes
        </label>
        <textarea
          id="bookmark-notes"
          rows={2}
          placeholder="Personal notes or context for later..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-xl border border-[#DCE4F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
        />
      </div>

      {uploadStage && (
        <div className="flex items-center gap-2 rounded-xl bg-[#EEF3FA] px-3.5 py-2.5 text-xs font-semibold text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]">
          <Loader2 className="h-4 w-4 animate-spin" />
          {uploadStage}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#DC2626] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]"
        >
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-semibold text-[#0F172A] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D5FD6] px-5 text-sm font-bold text-white transition hover:bg-[#174EB5] active:scale-[0.98] disabled:opacity-60 sm:flex-initial"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {tab === "link" ? "Save Link" : "Upload and Save"}
        </button>
      </div>
    </form>
  );
}

export function AddBookmarkSheet({
  open,
  initialType = "link",
  onClose,
}: {
  open: boolean;
  initialType?: BookmarkType;
  onClose: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#DCE4F0] bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6 dark:border-[#253352] dark:bg-[#131C2E]">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2
              id="add-sheet-title"
              className="text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Save to Bookmark Vault
            </h2>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Store links directly or upload images and files to your library.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close add bookmark dialog"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <AddBookmarkForm
          initialType={initialType}
          onCancel={onClose}
          onSuccess={() => onClose()}
        />
      </div>
    </div>
  );
}
