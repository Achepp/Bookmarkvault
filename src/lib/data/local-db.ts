import type {
  Bookmark,
  DriveConnection,
  DriveStorageQuota,
  Folder,
  Profile,
  Tag,
} from "@/types/bookmark";

const STORAGE_KEYS = {
  bookmarks: "bookmark_vault_v1_bookmarks",
  folders: "bookmark_vault_v1_folders",
  tags: "bookmark_vault_v1_tags",
  profile: "bookmark_vault_v1_profile",
  drive: "bookmark_vault_v1_drive",
  previewActive: "bookmark_vault_v1_preview_active",
  privacyAccepted: "bookmark_vault_v1_privacy_accepted",
};

const IDB_NAME = "bookmark-vault-blobs";
const IDB_STORE = "blobs";

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putLocalBlob(key: string, blob: Blob): Promise<void> {
  const db = await openBlobDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getLocalBlob(key: string): Promise<Blob | null> {
  const db = await openBlobDb();
  const result = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}

export async function deleteLocalBlob(key: string): Promise<void> {
  const db = await openBlobDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function isLocalPreviewActive(): boolean {
  return readJson<boolean>(STORAGE_KEYS.previewActive, false);
}

export function setLocalPreviewActive(active: boolean): void {
  writeJson(STORAGE_KEYS.previewActive, active);
}

export function getLocalPrivacyAccepted(): boolean {
  return readJson<boolean>(STORAGE_KEYS.privacyAccepted, false);
}

export function setLocalPrivacyAccepted(accepted: boolean): void {
  writeJson(STORAGE_KEYS.privacyAccepted, accepted);
}

export function getLocalProfile(): Profile {
  const now = new Date().toISOString();
  return readJson<Profile>(STORAGE_KEYS.profile, {
    id: "local-preview-user",
    full_name: "Personal Vault",
    email: "Local Preview Mode",
    avatar_url: null,
    accepted_privacy_at: null,
    created_at: now,
    updated_at: now,
  });
}

export function getLocalDriveConnection(): DriveConnection {
  const now = new Date().toISOString();
  return readJson<DriveConnection>(STORAGE_KEYS.drive, {
    id: "local-drive",
    user_id: "local-preview-user",
    google_account_email: null,
    root_folder_id: null,
    images_folder_id: null,
    files_folder_id: null,
    other_folder_id: null,
    connection_status: "disconnected",
    connected_at: null,
    updated_at: now,
  });
}

export function saveLocalDriveConnection(conn: DriveConnection): void {
  writeJson(STORAGE_KEYS.drive, conn);
}

export function getLocalBookmarks(): Bookmark[] {
  return readJson<Bookmark[]>(STORAGE_KEYS.bookmarks, []);
}

export function saveLocalBookmarks(bookmarks: Bookmark[]): void {
  writeJson(STORAGE_KEYS.bookmarks, bookmarks);
}

export function getLocalFolders(): Folder[] {
  return readJson<Folder[]>(STORAGE_KEYS.folders, []);
}

export function saveLocalFolders(folders: Folder[]): void {
  writeJson(STORAGE_KEYS.folders, folders);
}

export function getLocalTags(): Tag[] {
  return readJson<Tag[]>(STORAGE_KEYS.tags, []);
}

export function saveLocalTags(tags: Tag[]): void {
  writeJson(STORAGE_KEYS.tags, tags);
}

export function computeLocalStorageQuota(bookmarks: Bookmark[]): DriveStorageQuota {
  const usedBytes = bookmarks.reduce((sum, b) => sum + (b.file_size ?? 0), 0);
  return {
    usedBytes,
    limitBytes: null,
    usedInDriveBytes: usedBytes,
  };
}

export function clearLocalPreviewSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEYS.previewActive);
}
