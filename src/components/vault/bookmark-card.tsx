"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Folder as FolderIcon,
  Loader2,
  MoreVertical,
  RefreshCw,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import type { Bookmark } from "@/types/bookmark";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import { copyTextToClipboard, shareBookmarkAsset } from "@/lib/share-actions";
import { formatBytes, formatShortDate } from "@/lib/utils";

function StatusBadge({ status }: { status: Bookmark["upload_status"] }) {
  if (status === "saved") return null;

  const map: Record<
    Exclude<Bookmark["upload_status"], "saved">,
    { label: string; cls: string; icon: React.ReactNode }
  > = {
    draft: {
      label: "Draft",
      cls: "bg-[#EEF3FA] text-[#475569] dark:bg-[#1B2740] dark:text-[#94A3B8]",
      icon: <Clock className="h-3 w-3" />,
    },
    uploading: {
      label: "Uploading",
      cls: "bg-[#DBEAFE] text-[#1D5FD6] dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD]",
      icon: <RefreshCw className="h-3 w-3 animate-spin" />,
    },
    processing: {
      label: "Processing",
      cls: "bg-[#DBEAFE] text-[#1D5FD6] dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD]",
      icon: <RefreshCw className="h-3 w-3 animate-spin" />,
    },
    failed: {
      label: "Upload Failed",
      cls: "bg-[#FEE2E2] text-[#DC2626] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]",
      icon: <AlertCircle className="h-3 w-3" />,
    },
    needs_attention: {
      label: "Needs Attention",
      cls: "bg-[#FEF3C7] text-[#B45309] dark:bg-[#78350F]/40 dark:text-[#FCD34D]",
      icon: <AlertCircle className="h-3 w-3" />,
    },
  };

  const info = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${info.cls}`}
    >
      {info.icon}
      {info.label}
    </span>
  );
}

export function BookmarkCard({
  bookmark,
  variant = "list",
  onRequestDelete,
}: {
  bookmark: Bookmark;
  variant?: "list" | "grid";
  onRequestDelete?: (bookmark: Bookmark) => void;
}) {
  const { toggleFavorite, retryUpload, getLocalAssetUrl } = useVault();
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    bookmark.thumbnail_reference || null
  );
  const [retrying, setRetrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;

    if (bookmark.type === "image" && !bookmark.thumbnail_reference) {
      getLocalAssetUrl(bookmark).then((url) => {
        if (!active) {
          if (url && url.startsWith("blob:")) URL.revokeObjectURL(url);
          return;
        }
        if (url && url.startsWith("blob:")) objectUrlToRevoke = url;
        setPreviewUrl(url);
      });
    }

    return () => {
      active = false;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [bookmark, getLocalAssetUrl]);

  async function handleRetry(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setRetrying(true);
    try {
      await retryUpload(bookmark);
    } catch {
      // Errors surface on detail page if a replacement file is required
    } finally {
      setRetrying(false);
    }
  }

  async function handleCopyLink(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (bookmark.type !== "link" || !bookmark.url) return;
    const ok = await copyTextToClipboard(bookmark.url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleShare(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (bookmark.type === "link" || sharing) return;
    setSharing(true);
    try {
      const assetUrl =
        previewUrl ||
        (bookmark.drive_file_id ? `/api/drive/file/${bookmark.id}` : null);
      const result = await shareBookmarkAsset(bookmark, assetUrl);
      if (result === "copied" || result === "shared") {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } finally {
      setSharing(false);
    }
  }

  const subtitleText =
    bookmark.type === "link"
      ? bookmark.domain || "Website link"
      : [
          bookmark.original_filename || bookmark.mime_type || "File",
          bookmark.file_size ? formatBytes(bookmark.file_size) : null,
        ]
          .filter(Boolean)
          .join(" · ");

  if (variant === "grid") {
    return (
      <div className="group flex flex-col overflow-hidden rounded-2xl border border-[#DCE4F0] bg-white transition hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#131C2E]">
        <Link
          href={`/bookmarks/${bookmark.id}`}
          className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#EEF3FA] dark:bg-[#1B2740]"
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={bookmark.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <FolderBadgeIcon variant={bookmark.type} size={52} />
          )}
        </Link>

        <div className="flex flex-1 flex-col justify-between p-3.5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <Link
                href={`/bookmarks/${bookmark.id}`}
                className="line-clamp-2 text-sm font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
              >
                {bookmark.title}
              </Link>
              <button
                type="button"
                onClick={() => void toggleFavorite(bookmark.id)}
                aria-label={bookmark.is_favorite ? "Remove from favorites" : "Add to favorites"}
                className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
              >
                <Star
                  className={`h-4 w-4 ${
                    bookmark.is_favorite ? "fill-[#F59E0B] text-[#F59E0B]" : ""
                  }`}
                />
              </button>
            </div>
            <p className="mt-1 truncate text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              {subtitleText}
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
            <span className="truncate">{formatShortDate(bookmark.created_at)}</span>
            <div className="flex shrink-0 items-center gap-1">
              <StatusBadge status={bookmark.upload_status} />
              {bookmark.type === "link" && bookmark.url && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  aria-label="Copy link"
                  title={copied ? "Link copied" : "Copy link"}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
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
                  onClick={handleShare}
                  disabled={sharing}
                  aria-label="Share file"
                  title={copied ? "Shared" : "Share"}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] disabled:opacity-50 dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
                >
                  {sharing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : copied ? (
                    <Check className="h-4 w-4 text-[#15803D]" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-[#DCE4F0] bg-white p-3.5 transition hover:border-[#1D5FD6]/35 dark:border-[#253352] dark:bg-[#131C2E]">
      <Link
        href={`/bookmarks/${bookmark.id}`}
        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#EEF3FA] dark:bg-[#1B2740]"
      >
        {bookmark.type === "image" && previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={bookmark.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <FolderBadgeIcon variant={bookmark.type} size={46} />
        )}
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link
            href={`/bookmarks/${bookmark.id}`}
            className="truncate text-[15px] font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            {bookmark.title}
          </Link>
          <StatusBadge status={bookmark.upload_status} />
        </div>

        <p className="mt-0.5 truncate text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
          {subtitleText}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
          <span>{formatShortDate(bookmark.created_at)}</span>
          {bookmark.folder && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF3FA] px-2 py-0.5 text-[#0F172A] dark:bg-[#1B2740] dark:text-[#F8FAFC]">
              <FolderIcon className="h-3 w-3 text-[#F59E0B]" />
              {bookmark.folder.name}
            </span>
          )}
          {bookmark.tags.slice(0, 2).map((tag) => (
            <span
              key={tag.id}
              className="rounded-md bg-[#EEF3FA] px-2 py-0.5 text-[#1D5FD6] dark:bg-[#1B2740] dark:text-[#93C5FD]"
            >
              #{tag.name}
            </span>
          ))}
          {bookmark.upload_status === "saved" && bookmark.type !== "link" && (
            <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80]">
              <CheckCircle2 className="h-3 w-3" />
              Saved
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {bookmark.upload_status === "failed" && (
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-3 text-xs font-bold text-[#DC2626] transition hover:bg-[#FECACA] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
            Retry
          </button>
        )}

        {bookmark.type === "link" && bookmark.url && (
          <>
            <button
              type="button"
              onClick={handleCopyLink}
              aria-label="Copy link"
              title={copied ? "Link copied" : "Copy link"}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] sm:h-11 sm:w-11 dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#15803D]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
            <a
              href={bookmark.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${bookmark.title} in new tab`}
              className="hidden h-11 w-11 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] sm:inline-flex dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </>
        )}

        {(bookmark.type === "image" || bookmark.type === "file") && (
          <button
            type="button"
            onClick={handleShare}
            disabled={sharing}
            aria-label="Share file"
            title={copied ? "Shared" : "Share"}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] hover:text-[#1D5FD6] disabled:opacity-50 sm:h-11 sm:w-11 dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
          >
            {sharing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : copied ? (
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
          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
        >
          <Star
            className={`h-4 w-4 ${
              bookmark.is_favorite ? "fill-[#F59E0B] text-[#F59E0B]" : ""
            }`}
          />
        </button>

        {onRequestDelete ? (
          <button
            type="button"
            onClick={() => onRequestDelete(bookmark)}
            aria-label={`Delete ${bookmark.title}`}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#FEE2E2] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:bg-[#7F1D1D]/40 dark:hover:text-[#FCA5A5]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : (
          <Link
            href={`/bookmarks/${bookmark.id}`}
            aria-label={`Open details for ${bookmark.title}`}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
          >
            <MoreVertical className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
