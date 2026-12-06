"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import type { Bookmark } from "@/types/bookmark";

export function DeleteBookmarkDialog({
  bookmark,
  open,
  onClose,
  onConfirm,
}: {
  bookmark: Bookmark | null;
  open: boolean;
  onClose: () => void;
  onConfirm: (bookmark: Bookmark, deleteDriveFile: boolean) => Promise<void>;
}) {
  const [deleteDrive, setDeleteDrive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setDeleteDrive(false);
    setError(null);
    cancelBtnRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !bookmark) return null;

  const hasDriveFile = bookmark.type !== "link" && Boolean(bookmark.drive_file_id);

  async function handleConfirm() {
    if (!bookmark) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(bookmark, hasDriveFile ? deleteDrive : false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete bookmark.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#DCE4F0] bg-white p-6 shadow-xl dark:border-[#253352] dark:bg-[#131C2E]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#DC2626] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="delete-dialog-title"
                className="text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Delete Bookmark
              </h2>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                This action removes the bookmark from your library.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delete confirmation"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 rounded-xl bg-[#EEF3FA] px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] dark:bg-[#1B2740] dark:text-[#F8FAFC]">
          {bookmark.title}
        </p>

        {hasDriveFile && (
          <fieldset className="mt-4 space-y-2.5">
            <legend className="text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
              Google Drive file policy
            </legend>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#DCE4F0] p-3 transition hover:border-[#1D5FD6] dark:border-[#253352]">
              <input
                type="radio"
                name="driveDeletePolicy"
                checked={!deleteDrive}
                onChange={() => setDeleteDrive(false)}
                className="mt-1 h-4 w-4 accent-[#1D5FD6]"
              />
              <div>
                <span className="block text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Remove from Bookmark Vault only
                </span>
                <span className="block text-xs text-[#475569] dark:text-[#94A3B8]">
                  Keeps your original file safely stored inside your Google Drive.
                </span>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#DCE4F0] p-3 transition hover:border-[#DC2626] dark:border-[#253352]">
              <input
                type="radio"
                name="driveDeletePolicy"
                checked={deleteDrive}
                onChange={() => setDeleteDrive(true)}
                className="mt-1 h-4 w-4 accent-[#DC2626]"
              />
              <div>
                <span className="block text-sm font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                  Also delete file from Google Drive permanently
                </span>
                <span className="block text-xs text-[#475569] dark:text-[#94A3B8]">
                  Permanently deletes the file from Bookmark Vault in Google Drive.
                </span>
              </div>
            </label>
          </fieldset>
        )}

        {error && (
          <p className="mt-3 rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#DC2626] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-semibold text-[#0F172A] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 text-sm font-bold text-white transition hover:bg-[#B91C1C] disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            {submitting ? "Deleting..." : "Delete Bookmark"}
          </button>
        </div>
      </div>
    </div>
  );
}
