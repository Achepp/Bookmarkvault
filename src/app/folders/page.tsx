"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { FolderBadgeIcon } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";
import type { Folder } from "@/types/bookmark";

const FOLDER_COLORS = ["#F59E0B", "#1D5FD6", "#5B4AD1", "#0EA5E9", "#15803D", "#DC2626"];

export default function FoldersPage() {
  const router = useRouter();
  const { mode, loading, folders, bookmarks, createFolder, updateFolder, deleteFolder } =
    useVault();

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#F59E0B");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    try {
      await createFolder(newName.trim(), newColor);
      setNewName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create folder.");
    }
  }

  async function handleRename(id: string) {
    if (!editingName.trim()) return;
    try {
      await updateFolder(id, { name: editingName.trim() });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename folder.");
    }
  }

  const unfiledCount = bookmarks.filter((b) => !b.folder_id).length;

  return (
    <AppShell>
      <div className="space-y-6">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Folders</span>
          </Link>
        </header>

        {/* Create Folder Form */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#DCE4F0] bg-white p-4 dark:border-[#253352] dark:bg-[#131C2E]"
        >
          <h1 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Create New Folder
          </h1>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
            Folders organize bookmarks in Bookmark Vault without moving your Drive backup files.
          </p>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              placeholder="Folder name (e.g. Research, Invoices)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
            />

            <div className="flex items-center gap-1.5">
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  aria-label={`Select folder color ${c}`}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    newColor === c
                      ? "scale-110 border-[#0F172A] dark:border-white"
                      : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1D5FD6] px-4 text-sm font-bold text-white transition hover:bg-[#174EB5]"
            >
              <FolderPlus className="h-4 w-4" />
              New Folder
            </button>
          </div>

          {error && (
            <p className="mt-2 text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
              {error}
            </p>
          )}
        </form>

        {/* Folder List */}
        <div className="space-y-3">
          <Link
            href="/browse?folderId=unfiled"
            className="flex items-center justify-between rounded-2xl border border-[#DCE4F0] bg-white p-4 transition hover:border-[#1D5FD6]/40 dark:border-[#253352] dark:bg-[#131C2E]"
          >
            <div className="flex items-center gap-3.5">
              <FolderBadgeIcon variant="folder" size={44} tintColor="#94A3B8" />
              <div>
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">Unfiled</p>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  {unfiledCount} {unfiledCount === 1 ? "item" : "items"} without a folder
                </p>
              </div>
            </div>
          </Link>

          {folders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DCE4F0] bg-white p-8 text-center dark:border-[#253352] dark:bg-[#131C2E]">
              <p className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                No custom folders yet. Use the form above to add your first folder.
              </p>
            </div>
          ) : (
            folders.map((folder) => {
              const count = bookmarks.filter((b) => b.folder_id === folder.id).length;
              const isEditing = editingId === folder.id;

              return (
                <div
                  key={folder.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE4F0] bg-white p-4 dark:border-[#253352] dark:bg-[#131C2E]"
                >
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="min-h-[44px] flex-1 rounded-xl border border-[#DCE4F0] bg-[#F4F7FC] px-3 text-sm dark:border-[#253352] dark:bg-[#0B1120]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRename(folder.id)}
                        className="min-h-[44px] rounded-xl bg-[#1D5FD6] px-4 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-3 text-xs font-semibold dark:border-[#253352]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <Link
                        href={`/folders/${folder.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3.5"
                      >
                        <FolderBadgeIcon
                          variant="folder"
                          size={44}
                          tintColor={folder.color}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {folder.name}
                          </p>
                          <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                            {count} {count === 1 ? "item" : "items"}
                          </p>
                        </div>
                      </Link>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(folder.id);
                            setEditingName(folder.name);
                          }}
                          aria-label={`Rename ${folder.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FA] dark:text-[#94A3B8] dark:hover:bg-[#1B2740]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingFolder(folder)}
                          aria-label={`Delete ${folder.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] hover:bg-[#FEE2E2] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:bg-[#7F1D1D]/40 dark:hover:text-[#FCA5A5]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {deletingFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DCE4F0] bg-white p-6 shadow-xl dark:border-[#253352] dark:bg-[#131C2E]">
            <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Delete folder &quot;{deletingFolder.name}&quot;?
            </h2>
            <p className="mt-2 text-sm text-[#475569] dark:text-[#94A3B8]">
              Bookmarks inside this folder will be moved to Unfiled. Files in Google Drive are never deleted when removing a folder.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingFolder(null)}
                className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-semibold dark:border-[#253352]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteFolder(deletingFolder.id);
                  setDeletingFolder(null);
                }}
                className="min-h-[44px] rounded-xl bg-[#DC2626] px-4 text-sm font-bold text-white"
              >
                Delete Folder
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
