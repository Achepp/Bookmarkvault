"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  Bookmark,
  DriveConnection,
  DriveStorageQuota,
  Folder,
  Profile,
  Tag,
} from "@/types/bookmark";
import {
  clearLocalPreviewSession,
  computeLocalStorageQuota,
  deleteLocalBlob,
  getLocalBlob,
  getLocalBookmarks,
  getLocalDriveConnection,
  getLocalFolders,
  getLocalPrivacyAccepted,
  getLocalProfile,
  getLocalTags,
  isLocalPreviewActive,
  putLocalBlob,
  saveLocalBookmarks,
  saveLocalDriveConnection,
  saveLocalFolders,
  saveLocalTags,
  setLocalPreviewActive,
  setLocalPrivacyAccepted,
} from "./local-db";

export type VaultMode = "supabase" | "local-preview" | "unauthenticated";

interface CreateLinkInput {
  url: string;
  title?: string;
  description?: string | null;
  notes?: string | null;
  folderId?: string | null;
  tags?: string[];
  isFavorite?: boolean;
  thumbnailReference?: string | null;
  sourceUrl?: string | null;
}

interface UploadAssetInput {
  type: "image" | "file";
  file: File;
  title?: string;
  description?: string | null;
  notes?: string | null;
  folderId?: string | null;
  tags?: string[];
  isFavorite?: boolean;
  simulateFailure?: boolean;
}

interface UpdateBookmarkInput {
  title?: string;
  description?: string | null;
  notes?: string | null;
  url?: string;
  folderId?: string | null;
  tags?: string[];
  isFavorite?: boolean;
}

interface VaultContextValue {
  mode: VaultMode;
  loading: boolean;
  error: string | null;
  supabaseConfigured: boolean;
  user: Profile | null;
  driveConnection: DriveConnection | null;
  driveQuota: DriveStorageQuota | null;
  bookmarks: Bookmark[];
  folders: Folder[];
  tags: Tag[];
  refresh: () => Promise<void>;
  enterLocalPreview: () => Promise<void>;
  acceptPrivacy: () => Promise<void>;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (input: {
    email: string;
    password: string;
    fullName?: string;
    nextPath?: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  connectDrive: (nextPath?: string) => void;
  disconnectDrive: () => Promise<void>;
  syncDrive: () => Promise<{ imported: number; scanned: number; skipped: number }>;
  createLink: (input: CreateLinkInput) => Promise<Bookmark>;
  uploadAsset: (input: UploadAssetInput) => Promise<Bookmark>;
  retryUpload: (bookmark: Bookmark, replacementFile?: File) => Promise<Bookmark>;
  updateBookmark: (id: string, input: UpdateBookmarkInput) => Promise<Bookmark>;
  toggleFavorite: (id: string) => Promise<void>;
  deleteBookmark: (id: string, deleteDriveFile?: boolean) => Promise<void>;
  createFolder: (name: string, color?: string) => Promise<Folder>;
  updateFolder: (id: string, updates: { name?: string; color?: string }) => Promise<Folder>;
  deleteFolder: (id: string) => Promise<void>;
  getLocalAssetUrl: (bookmark: Bookmark) => Promise<string | null>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

function normalizeTags(
  userId: string,
  names: string[],
  existingTags: Tag[]
): { resolved: Tag[]; updatedCatalog: Tag[] } {
  const catalog = [...existingTags];
  const resolved: Tag[] = [];
  const seen = new Set<string>();

  for (const raw of names) {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let found = catalog.find((t) => t.name.toLowerCase() === key);
    if (!found) {
      found = {
        id: crypto.randomUUID(),
        user_id: userId,
        name: clean,
        created_at: new Date().toISOString(),
      };
      catalog.push(found);
    }
    resolved.push(found);
  }

  return { resolved, updatedCatalog: catalog };
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const supabaseConfigured = isSupabaseConfigured();
  const [mode, setMode] = useState<VaultMode>("unauthenticated");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<Profile | null>(null);
  const [driveConnection, setDriveConnection] = useState<DriveConnection | null>(null);
  const [driveQuota, setDriveQuota] = useState<DriveStorageQuota | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  const loadLocalState = useCallback(() => {
    const localUser = getLocalProfile();
    if (getLocalPrivacyAccepted() && !localUser.accepted_privacy_at) {
      localUser.accepted_privacy_at = new Date().toISOString();
    }
    const localDrive = getLocalDriveConnection();
    const localFolders = getLocalFolders();
    const folderMap = new Map(localFolders.map((f) => [f.id, f]));
    const localBookmarks = getLocalBookmarks().map((b) => ({
      ...b,
      folder: b.folder_id ? folderMap.get(b.folder_id) ?? null : null,
    }));
    const localTags = getLocalTags();

    setUser(localUser);
    setDriveConnection(localDrive);
    setDriveQuota(computeLocalStorageQuota(localBookmarks));
    setFolders(localFolders);
    setBookmarks(localBookmarks);
    setTags(localTags);
    setMode("local-preview");
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (supabaseConfigured) {
        const supabase = createSupabaseBrowserClient();
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (authUser) {
          const [profileRes, bookmarksRes, foldersRes, tagsRes, driveRes] = await Promise.all([
            supabase.from("profiles").select("*").eq("id", authUser.id).maybeSingle(),
            fetch("/api/bookmarks?pageSize=100", { cache: "no-store" }),
            fetch("/api/folders", { cache: "no-store" }),
            fetch("/api/tags", { cache: "no-store" }),
            fetch("/api/drive/status", { cache: "no-store" }),
          ]);

          const profileData = profileRes.data as Profile | null;
          setUser(
            profileData ?? {
              id: authUser.id,
              full_name:
                authUser.user_metadata?.full_name || authUser.user_metadata?.name || null,
              email: authUser.email ?? null,
              avatar_url:
                authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || null,
              accepted_privacy_at: null,
              created_at: authUser.created_at,
              updated_at: authUser.created_at,
            }
          );

          if (bookmarksRes.ok) {
            const bJson = await bookmarksRes.json();
            setBookmarks(bJson.bookmarks ?? []);
          }
          if (foldersRes.ok) {
            const fJson = await foldersRes.json();
            setFolders(fJson.folders ?? []);
          }
          if (tagsRes.ok) {
            const tJson = await tagsRes.json();
            setTags(tJson.tags ?? []);
          }
          if (driveRes.ok) {
            const dJson = await driveRes.json();
            setDriveConnection(dJson.connection ?? null);
            setDriveQuota(dJson.quota ?? null);
          }

          setMode("supabase");
          setLoading(false);
          return;
        }
      }

      if (isLocalPreviewActive()) {
        loadLocalState();
      } else {
        setMode("unauthenticated");
        setUser(null);
        setDriveConnection(null);
        setDriveQuota(null);
        setBookmarks([]);
        setFolders([]);
        setTags([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Bookmark Vault.");
    } finally {
      setLoading(false);
    }
  }, [supabaseConfigured, loadLocalState]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enterLocalPreview = useCallback(async () => {
    setLocalPreviewActive(true);
    loadLocalState();
  }, [loadLocalState]);

  const acceptPrivacy = useCallback(async () => {
    if (mode === "supabase") {
      const res = await fetch("/api/profile/privacy", { method: "POST" });
      if (!res.ok) throw new Error("Could not save privacy acceptance.");
      await refresh();
      return;
    }
    setLocalPrivacyAccepted(true);
    loadLocalState();
  }, [mode, refresh, loadLocalState]);

  const signInWithGoogle = useCallback(
    async (nextPath = "/") => {
      if (!supabaseConfigured) {
        throw new Error(
          "Supabase is not configured in this environment. Use Local Preview Mode or add Supabase keys to .env.local."
        );
      }
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(
        nextPath
      )}`;
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (authError) throw authError;
    },
    [supabaseConfigured]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!supabaseConfigured) {
        throw new Error(
          "Supabase is not configured in this environment. Use Local Preview Mode or add Supabase keys to .env.local."
        );
      }
      const supabase = createSupabaseBrowserClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
      await refresh();
    },
    [supabaseConfigured, refresh]
  );

  const signUpWithEmail = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName?: string;
      nextPath?: string;
    }): Promise<{ needsEmailConfirmation: boolean }> => {
      if (!supabaseConfigured) {
        throw new Error(
          "Supabase is not configured in this environment. Use Local Preview Mode or add Supabase keys to .env.local."
        );
      }
      const supabase = createSupabaseBrowserClient();
      const emailRedirectTo = `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(
        input.nextPath || "/"
      )}`;
      const { data, error: authError } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          emailRedirectTo,
          data: input.fullName?.trim()
            ? { full_name: input.fullName.trim() }
            : undefined,
        },
      });
      if (authError) throw authError;
      if (data.session) {
        await refresh();
        return { needsEmailConfirmation: false };
      }
      return { needsEmailConfirmation: true };
    },
    [supabaseConfigured, refresh]
  );

  const signOut = useCallback(async () => {
    if (mode === "supabase" && supabaseConfigured) {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    }
    clearLocalPreviewSession();
    setMode("unauthenticated");
    setUser(null);
    setDriveConnection(null);
    setDriveQuota(null);
    setBookmarks([]);
    setFolders([]);
    setTags([]);
  }, [mode, supabaseConfigured]);

  const connectDrive = useCallback(
    (nextPath = "/settings") => {
      if (mode === "supabase") {
        window.location.href = `/api/drive/connect?next=${encodeURIComponent(nextPath)}`;
        return;
      }

      const now = new Date().toISOString();
      const nextConn: DriveConnection = {
        id: "local-drive",
        user_id: "local-preview-user",
        google_account_email: "local-storage@device",
        root_folder_id: "local-root",
        images_folder_id: "local-images",
        files_folder_id: "local-files",
        other_folder_id: "local-other",
        connection_status: "connected",
        connected_at: now,
        updated_at: now,
      };
      saveLocalDriveConnection(nextConn);
      setDriveConnection(nextConn);
    },
    [mode]
  );

  const disconnectDrive = useCallback(async () => {
    if (mode === "supabase") {
      const res = await fetch("/api/drive/disconnect", { method: "POST" });
      if (!res.ok) throw new Error("Failed to disconnect Google Drive.");
      await refresh();
      return;
    }

    const nextConn: DriveConnection = {
      id: "local-drive",
      user_id: "local-preview-user",
      google_account_email: null,
      root_folder_id: null,
      images_folder_id: null,
      files_folder_id: null,
      other_folder_id: null,
      connection_status: "disconnected",
      connected_at: null,
      updated_at: new Date().toISOString(),
    };
    saveLocalDriveConnection(nextConn);
    setDriveConnection(nextConn);
  }, [mode, refresh]);

  const syncDrive = useCallback(async (): Promise<{
    imported: number;
    scanned: number;
    skipped: number;
  }> => {
    if (mode !== "supabase") {
      return { imported: 0, scanned: 0, skipped: 0 };
    }
    const res = await fetch("/api/drive/sync", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to sync files from Google Drive.");
    }
    await refresh();
    return {
      imported: Number(data.imported ?? 0),
      scanned: Number(data.scanned ?? 0),
      skipped: Number(data.skipped ?? 0),
    };
  }, [mode, refresh]);

  const createLink = useCallback(
    async (input: CreateLinkInput): Promise<Bookmark> => {
      if (mode === "supabase") {
        const res = await fetch("/api/bookmarks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "link", ...input }),
        });
        const data = await res.json();
        if (!res.ok || !data.bookmark) {
          throw new Error(data.error || "Failed to save link.");
        }
        setBookmarks((prev) => [data.bookmark, ...prev]);
        return data.bookmark;
      }

      const rawUrl = input.url.trim();
      const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl)
        ? rawUrl
        : `https://${rawUrl}`;
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Only HTTP and HTTPS URLs are allowed.");
      }

      const now = new Date().toISOString();
      const domain = parsed.hostname.replace(/^www\./, "");
      const { resolved, updatedCatalog } = normalizeTags(
        "local-preview-user",
        input.tags ?? [],
        tags
      );
      const folderObj = input.folderId
        ? folders.find((f) => f.id === input.folderId) ?? null
        : null;

      const created: Bookmark = {
        id: crypto.randomUUID(),
        user_id: "local-preview-user",
        folder_id: input.folderId ?? null,
        folder: folderObj,
        type: "link",
        title: input.title?.trim() || domain,
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        url: parsed.toString(),
        domain,
        source_url: input.sourceUrl || parsed.toString(),
        drive_file_id: null,
        drive_web_view_link: null,
        thumbnail_reference: input.thumbnailReference || null,
        original_filename: null,
        mime_type: null,
        file_size: null,
        upload_status: "saved",
        is_favorite: Boolean(input.isFavorite),
        tags: resolved,
        latest_upload_job: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      const nextBookmarks = [created, ...bookmarks];
      saveLocalTags(updatedCatalog);
      saveLocalBookmarks(nextBookmarks);
      setTags(updatedCatalog);
      setBookmarks(nextBookmarks);
      return created;
    },
    [mode, bookmarks, folders, tags]
  );

  const uploadAsset = useCallback(
    async (input: UploadAssetInput): Promise<Bookmark> => {
      if (mode === "supabase") {
        const fd = new FormData();
        fd.append("type", input.type);
        fd.append("file", input.file);
        fd.append("title", input.title?.trim() || input.file.name);
        if (input.description) fd.append("description", input.description);
        if (input.notes) fd.append("notes", input.notes);
        if (input.folderId) fd.append("folderId", input.folderId);
        if (input.tags?.length) fd.append("tags", input.tags.join(","));
        fd.append("isFavorite", String(Boolean(input.isFavorite)));
        fd.append("idempotencyKey", crypto.randomUUID());

        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const data = await res.json();
        if (data.bookmark) {
          setBookmarks((prev) => [data.bookmark, ...prev]);
        }
        if (!res.ok) {
          throw new Error(data.error || "Upload failed.");
        }
        return data.bookmark;
      }

      const id = crypto.randomUUID();
      const blobKey = `blob_${id}`;
      await putLocalBlob(blobKey, input.file);

      const now = new Date().toISOString();
      const { resolved, updatedCatalog } = normalizeTags(
        "local-preview-user",
        input.tags ?? [],
        tags
      );
      const folderObj = input.folderId
        ? folders.find((f) => f.id === input.folderId) ?? null
        : null;

      const failed = Boolean(input.simulateFailure);
      const created: Bookmark = {
        id,
        user_id: "local-preview-user",
        folder_id: input.folderId ?? null,
        folder: folderObj,
        type: input.type,
        title: input.title?.trim() || input.file.name,
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        url: null,
        domain: null,
        source_url: null,
        drive_file_id: failed ? null : `local_${id}`,
        drive_web_view_link: null,
        thumbnail_reference: null,
        original_filename: input.file.name,
        mime_type: input.file.type || "application/octet-stream",
        file_size: input.file.size,
        upload_status: failed ? "failed" : "saved",
        is_favorite: Boolean(input.isFavorite),
        tags: resolved,
        latest_upload_job: failed
          ? {
              id: crypto.randomUUID(),
              user_id: "local-preview-user",
              bookmark_id: id,
              idempotency_key: id,
              status: "failed",
              retry_count: 0,
              error_code: "LOCAL_TEST_FAIL",
              error_message: "Simulated failure for retry verification.",
              created_at: now,
              updated_at: now,
            }
          : null,
        local_blob_key: blobKey,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      const nextBookmarks = [created, ...bookmarks];
      saveLocalTags(updatedCatalog);
      saveLocalBookmarks(nextBookmarks);
      setTags(updatedCatalog);
      setBookmarks(nextBookmarks);
      setDriveQuota(computeLocalStorageQuota(nextBookmarks));
      if (failed) {
        throw new Error("Simulated upload error. Draft metadata kept for retry.");
      }
      return created;
    },
    [mode, bookmarks, folders, tags]
  );

  const retryUpload = useCallback(
    async (bookmark: Bookmark, replacementFile?: File): Promise<Bookmark> => {
      if (mode === "supabase") {
        const jobId = bookmark.latest_upload_job?.id;
        if (!jobId) {
          throw new Error("No pending upload job found for this item.");
        }
        const fd = new FormData();
        if (replacementFile) fd.append("file", replacementFile);
        const res = await fetch(`/api/upload/${jobId}/retry`, {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok || !data.bookmark) {
          throw new Error(data.error || "Retry failed.");
        }
        setBookmarks((prev) =>
          prev.map((item) => (item.id === bookmark.id ? data.bookmark : item))
        );
        return data.bookmark;
      }

      if (replacementFile && bookmark.local_blob_key) {
        await putLocalBlob(bookmark.local_blob_key, replacementFile);
      }

      const updated: Bookmark = {
        ...bookmark,
        drive_file_id: `local_${bookmark.id}`,
        upload_status: "saved",
        updated_at: new Date().toISOString(),
        latest_upload_job: bookmark.latest_upload_job
          ? {
              ...bookmark.latest_upload_job,
              status: "saved",
              retry_count: bookmark.latest_upload_job.retry_count + 1,
              error_code: null,
              error_message: null,
              updated_at: new Date().toISOString(),
            }
          : null,
      };

      const nextBookmarks = bookmarks.map((b) => (b.id === bookmark.id ? updated : b));
      saveLocalBookmarks(nextBookmarks);
      setBookmarks(nextBookmarks);
      return updated;
    },
    [mode, bookmarks]
  );

  const updateBookmark = useCallback(
    async (id: string, input: UpdateBookmarkInput): Promise<Bookmark> => {
      if (mode === "supabase") {
        const res = await fetch(`/api/bookmarks/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok || !data.bookmark) {
          throw new Error(data.error || "Failed to update bookmark.");
        }
        setBookmarks((prev) => prev.map((b) => (b.id === id ? data.bookmark : b)));
        return data.bookmark;
      }

      const existing = bookmarks.find((b) => b.id === id);
      if (!existing) throw new Error("Bookmark not found.");

      let nextTags = existing.tags;
      let nextCatalog = tags;
      if (input.tags !== undefined) {
        const res = normalizeTags("local-preview-user", input.tags, tags);
        nextTags = res.resolved;
        nextCatalog = res.updatedCatalog;
      }

      const nextFolderId =
        input.folderId !== undefined ? input.folderId : existing.folder_id;
      const folderObj = nextFolderId
        ? folders.find((f) => f.id === nextFolderId) ?? null
        : null;

      let nextUrl = existing.url;
      let nextDomain = existing.domain;
      if (input.url !== undefined && existing.type === "link") {
        const parsed = new URL(
          /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input.url.trim())
            ? input.url.trim()
            : `https://${input.url.trim()}`
        );
        nextUrl = parsed.toString();
        nextDomain = parsed.hostname.replace(/^www\./, "");
      }

      const updated: Bookmark = {
        ...existing,
        title: input.title !== undefined ? input.title.trim() : existing.title,
        description:
          input.description !== undefined
            ? input.description?.trim() || null
            : existing.description,
        notes:
          input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
        url: nextUrl,
        domain: nextDomain,
        folder_id: nextFolderId,
        folder: folderObj,
        tags: nextTags,
        is_favorite:
          input.isFavorite !== undefined ? input.isFavorite : existing.is_favorite,
        updated_at: new Date().toISOString(),
      };

      const nextBookmarks = bookmarks.map((b) => (b.id === id ? updated : b));
      saveLocalTags(nextCatalog);
      saveLocalBookmarks(nextBookmarks);
      setTags(nextCatalog);
      setBookmarks(nextBookmarks);
      return updated;
    },
    [mode, bookmarks, folders, tags]
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const target = bookmarks.find((b) => b.id === id);
      if (!target) return;
      await updateBookmark(id, { isFavorite: !target.is_favorite });
    },
    [bookmarks, updateBookmark]
  );

  const deleteBookmark = useCallback(
    async (id: string, deleteDriveFile = false) => {
      if (mode === "supabase") {
        const res = await fetch(
          `/api/bookmarks/${id}?deleteDriveFile=${deleteDriveFile ? "true" : "false"}`,
          { method: "DELETE" }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to delete bookmark.");
        }
        setBookmarks((prev) => prev.filter((b) => b.id !== id));
        return;
      }

      const target = bookmarks.find((b) => b.id === id);
      if (target?.local_blob_key && deleteDriveFile) {
        await deleteLocalBlob(target.local_blob_key).catch(() => undefined);
      } else if (target?.local_blob_key) {
        await deleteLocalBlob(target.local_blob_key).catch(() => undefined);
      }

      const nextBookmarks = bookmarks.filter((b) => b.id !== id);
      saveLocalBookmarks(nextBookmarks);
      setBookmarks(nextBookmarks);
      setDriveQuota(computeLocalStorageQuota(nextBookmarks));
    },
    [mode, bookmarks]
  );

  const createFolder = useCallback(
    async (name: string, color = "#F59E0B"): Promise<Folder> => {
      const cleanName = name.trim();
      if (!cleanName) throw new Error("Folder name is required.");

      if (mode === "supabase") {
        const res = await fetch("/api/folders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: cleanName, color }),
        });
        const data = await res.json();
        if (!res.ok || !data.folder) {
          throw new Error(data.error || "Failed to create folder.");
        }
        setFolders((prev) => [...prev, data.folder]);
        return data.folder;
      }

      const now = new Date().toISOString();
      const created: Folder = {
        id: crypto.randomUUID(),
        user_id: "local-preview-user",
        name: cleanName,
        color,
        icon: "folder",
        parent_id: null,
        drive_folder_id: null,
        created_at: now,
        updated_at: now,
      };
      const next = [...folders, created].sort((a, b) => a.name.localeCompare(b.name));
      saveLocalFolders(next);
      setFolders(next);
      return created;
    },
    [mode, folders]
  );

  const updateFolder = useCallback(
    async (id: string, updates: { name?: string; color?: string }): Promise<Folder> => {
      if (mode === "supabase") {
        const res = await fetch(`/api/folders/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        });
        const data = await res.json();
        if (!res.ok || !data.folder) {
          throw new Error(data.error || "Failed to update folder.");
        }
        setFolders((prev) => prev.map((f) => (f.id === id ? data.folder : f)));
        setBookmarks((prev) =>
          prev.map((b) => (b.folder_id === id ? { ...b, folder: data.folder } : b))
        );
        return data.folder;
      }

      const target = folders.find((f) => f.id === id);
      if (!target) throw new Error("Folder not found.");
      const updated: Folder = {
        ...target,
        name: updates.name?.trim() || target.name,
        color: updates.color || target.color,
        updated_at: new Date().toISOString(),
      };
      const nextFolders = folders.map((f) => (f.id === id ? updated : f));
      const nextBookmarks = bookmarks.map((b) =>
        b.folder_id === id ? { ...b, folder: updated } : b
      );
      saveLocalFolders(nextFolders);
      saveLocalBookmarks(nextBookmarks);
      setFolders(nextFolders);
      setBookmarks(nextBookmarks);
      return updated;
    },
    [mode, folders, bookmarks]
  );

  const deleteFolder = useCallback(
    async (id: string) => {
      if (mode === "supabase") {
        const res = await fetch(`/api/folders/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Failed to delete folder.");
        setFolders((prev) => prev.filter((f) => f.id !== id));
        setBookmarks((prev) =>
          prev.map((b) => (b.folder_id === id ? { ...b, folder_id: null, folder: null } : b))
        );
        return;
      }

      const nextFolders = folders.filter((f) => f.id !== id);
      const nextBookmarks = bookmarks.map((b) =>
        b.folder_id === id ? { ...b, folder_id: null, folder: null } : b
      );
      saveLocalFolders(nextFolders);
      saveLocalBookmarks(nextBookmarks);
      setFolders(nextFolders);
      setBookmarks(nextBookmarks);
    },
    [mode, folders, bookmarks]
  );

  const getLocalAssetUrl = useCallback(
    async (bookmark: Bookmark): Promise<string | null> => {
      if (mode === "supabase") {
        if (!bookmark.drive_file_id) return null;
        return `/api/drive/file/${bookmark.id}`;
      }
      if (!bookmark.local_blob_key) return null;
      const blob = await getLocalBlob(bookmark.local_blob_key);
      if (!blob) return null;
      return URL.createObjectURL(blob);
    },
    [mode]
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      mode,
      loading,
      error,
      supabaseConfigured,
      user,
      driveConnection,
      driveQuota,
      bookmarks,
      folders,
      tags,
      refresh,
      enterLocalPreview,
      acceptPrivacy,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      connectDrive,
      disconnectDrive,
      syncDrive,
      createLink,
      uploadAsset,
      retryUpload,
      updateBookmark,
      toggleFavorite,
      deleteBookmark,
      createFolder,
      updateFolder,
      deleteFolder,
      getLocalAssetUrl,
    }),
    [
      mode,
      loading,
      error,
      supabaseConfigured,
      user,
      driveConnection,
      driveQuota,
      bookmarks,
      folders,
      tags,
      refresh,
      enterLocalPreview,
      acceptPrivacy,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      connectDrive,
      disconnectDrive,
      syncDrive,
      createLink,
      uploadAsset,
      retryUpload,
      updateBookmark,
      toggleFavorite,
      deleteBookmark,
      createFolder,
      updateFolder,
      deleteFolder,
      getLocalAssetUrl,
    ]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error("useVault must be used inside VaultProvider.");
  }
  return ctx;
}
