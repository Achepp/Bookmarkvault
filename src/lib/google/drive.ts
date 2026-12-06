import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import type { DriveStorageQuota } from "@/types/bookmark";

const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
const DRIVE_FULL_SCOPE = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email";

export function getConfiguredDriveRootFolderId(): string | null {
  const raw = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim();
  if (!raw) return null;
  const folderMatch = raw.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  return folderMatch ? folderMatch[1] : raw;
}

function getDriveScope(): string {
  return getConfiguredDriveRootFolderId() ? DRIVE_FULL_SCOPE : DRIVE_FILE_SCOPE;
}
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const DRIVE_ABOUT_URL = "https://www.googleapis.com/drive/v3/about";

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_DRIVE_REDIRECT_URI?.trim()
  );
}

export function buildDriveAuthUrl(state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const redirectUri = process.env.GOOGLE_DRIVE_REDIRECT_URI?.trim();
  if (!clientId || !redirectUri) {
    throw new Error("Google Drive OAuth credentials are not configured.");
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: getDriveScope(),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeDriveCode(code: string): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  scope: string;
}> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_DRIVE_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google Drive OAuth credentials are not configured.");
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to exchange Google Drive code.");
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    expiresIn: Number(data.expires_in ?? 3600),
    scope: data.scope ?? getDriveScope(),
  };
}

export async function refreshDriveAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  expiresIn: number;
}> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Google Drive OAuth credentials are not configured.");
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    const err = new Error(data.error_description || data.error || "Drive refresh failed.");
    (err as Error & { code?: string }).code = data.error;
    throw err;
  }

  return {
    accessToken: data.access_token,
    expiresIn: Number(data.expires_in ?? 3600),
  };
}

export async function revokeDriveToken(token: string): Promise<void> {
  await fetch(GOOGLE_REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string | null> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return typeof data.email === "string" ? data.email : null;
}

export async function getValidDriveToken(userId: string): Promise<string> {
  const admin = createSupabaseAdminClient();
  const { data: tokenRow, error } = await admin
    .from("drive_tokens")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !tokenRow) {
    throw new Error("Google Drive is not connected.");
  }

  const expiresAt = tokenRow.expires_at ? new Date(tokenRow.expires_at).getTime() : 0;
  const isNearExpiry = !expiresAt || expiresAt - Date.now() < 120_000;

  if (!isNearExpiry) {
    return decryptSecret(tokenRow.encrypted_access_token);
  }

  if (!tokenRow.encrypted_refresh_token) {
    await admin
      .from("drive_connections")
      .update({ connection_status: "needs_reconnect" })
      .eq("user_id", userId);
    throw new Error("Google Drive authorization expired. Please reconnect your account.");
  }

  try {
    const refreshToken = decryptSecret(tokenRow.encrypted_refresh_token);
    const refreshed = await refreshDriveAccessToken(refreshToken);
    const nextExpiry = new Date(Date.now() + refreshed.expiresIn * 1000).toISOString();

    await admin
      .from("drive_tokens")
      .update({
        encrypted_access_token: encryptSecret(refreshed.accessToken),
        expires_at: nextExpiry,
      })
      .eq("user_id", userId);

    return refreshed.accessToken;
  } catch (err) {
    await admin
      .from("drive_connections")
      .update({ connection_status: "needs_reconnect" })
      .eq("user_id", userId);
    throw err;
  }
}

async function findDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string | null> {
  const escaped = name.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : " and 'root' in parents";
  const q = `name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentClause}`;

  const url = `${DRIVE_FILES_URL}?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.files?.[0]?.id ?? null;
}

async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const res = await fetch(`${DRIVE_FILES_URL}?supportsAllDrives=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || `Failed to create Drive folder ${name}.`);
  }
  return data.id;
}

async function ensureFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const existing = await findDriveFolder(accessToken, name, parentId);
  if (existing) return existing;
  return createDriveFolder(accessToken, name, parentId);
}

export async function ensureVaultFolders(accessToken: string): Promise<{
  rootFolderId: string;
  imagesFolderId: string;
  filesFolderId: string;
  otherFolderId: string;
}> {
  const rootFolderId =
    getConfiguredDriveRootFolderId() ??
    (await ensureFolder(accessToken, "Bookmark Vault"));
  const [imagesFolderId, filesFolderId, otherFolderId] = await Promise.all([
    ensureFolder(accessToken, "Images", rootFolderId),
    ensureFolder(accessToken, "Files", rootFolderId),
    ensureFolder(accessToken, "Other", rootFolderId),
  ]);

  return { rootFolderId, imagesFolderId, filesFolderId, otherFolderId };
}

export async function uploadFileToDrive(
  accessToken: string,
  params: {
    buffer: Buffer;
    fileName: string;
    mimeType: string;
    parentFolderId: string;
  }
): Promise<{ id: string; webViewLink: string | null }> {
  const { buffer, fileName, mimeType, parentFolderId } = params;
  const metadata = {
    name: fileName,
    parents: [parentFolderId],
  };

  // Use resumable upload for files > 5MB
  if (buffer.byteLength > 5 * 1024 * 1024) {
    const initRes = await fetch(
      `${DRIVE_UPLOAD_URL}?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": mimeType,
          "X-Upload-Content-Length": String(buffer.byteLength),
        },
        body: JSON.stringify(metadata),
      }
    );

    if (!initRes.ok) {
      const errText = await initRes.text();
      throw new Error(`Could not start resumable Drive upload: ${errText}`);
    }

    const sessionUri = initRes.headers.get("location");
    if (!sessionUri) {
      throw new Error("Drive resumable upload session URI missing.");
    }

    const uploadRes = await fetch(sessionUri, {
      method: "PUT",
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(buffer.byteLength),
      },
      body: new Uint8Array(buffer),
    });

    const data = await uploadRes.json();
    if (!uploadRes.ok || !data.id) {
      throw new Error(data.error?.message || "Drive resumable upload failed.");
    }

    return { id: data.id, webViewLink: data.webViewLink ?? null };
  }

  // Multipart upload for <= 5MB
  const boundary = `bv_boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metaPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    "utf8"
  );
  const mediaHeader = Buffer.from(
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    "utf8"
  );
  const closing = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const multipartBody = Buffer.concat([metaPart, mediaHeader, buffer, closing]);

  const res = await fetch(
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(multipartBody.byteLength),
      },
      body: new Uint8Array(multipartBody),
    }
  );

  const data = await res.json();
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || "Google Drive upload failed.");
  }

  return { id: data.id, webViewLink: data.webViewLink ?? null };
}

export async function fetchDriveFileStream(
  accessToken: string,
  fileId: string
): Promise<Response> {
  return fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function deleteDriveFile(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(`Failed to delete Drive file: ${text}`);
  }
}

export interface DriveListedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  webViewLink: string | null;
  createdTime: string | null;
  modifiedTime: string | null;
  parents: string[];
}

export async function listDriveFilesInFolders(
  accessToken: string,
  initialFolderIds: string[]
): Promise<DriveListedFile[]> {
  const maxDepth = 3;
  const maxFolders = 25;
  const maxFiles = 500;

  const queue: Array<{ folderId: string; depth: number }> = [];
  const queued = new Set<string>();
  for (const id of initialFolderIds) {
    const clean = id?.trim();
    if (clean && !queued.has(clean)) {
      queued.add(clean);
      queue.push({ folderId: clean, depth: 0 });
    }
  }

  const visitedFolders = new Set<string>();
  const filesById = new Map<string, DriveListedFile>();

  while (queue.length > 0 && visitedFolders.size < maxFolders && filesById.size < maxFiles) {
    const current = queue.shift();
    if (!current || visitedFolders.has(current.folderId)) continue;
    visitedFolders.add(current.folderId);

    const escapedId = current.folderId.replace(/'/g, "\\'");
    const q = `'${escapedId}' in parents and trashed = false`;
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        q,
        fields:
          "nextPageToken,files(id,name,mimeType,size,webViewLink,createdTime,modifiedTime,parents)",
        pageSize: "100",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      });
      if (pageToken) params.set("pageToken", pageToken);

      const res = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData?.error?.message || `Failed to list files in Drive folder (${res.status}).`
        );
      }

      const data = await res.json();
      const items = Array.isArray(data.files) ? data.files : [];

      for (const item of items) {
        if (!item?.id || !item?.name) continue;
        if (item.mimeType === "application/vnd.google-apps.folder") {
          if (current.depth < maxDepth && !queued.has(item.id)) {
            queued.add(item.id);
            queue.push({ folderId: item.id, depth: current.depth + 1 });
          }
          continue;
        }

        if (!filesById.has(item.id)) {
          const parsedSize =
            item.size !== undefined && item.size !== null ? Number(item.size) : null;
          filesById.set(item.id, {
            id: String(item.id),
            name: String(item.name),
            mimeType: String(item.mimeType || "application/octet-stream"),
            size: Number.isFinite(parsedSize) ? parsedSize : null,
            webViewLink: typeof item.webViewLink === "string" ? item.webViewLink : null,
            createdTime: typeof item.createdTime === "string" ? item.createdTime : null,
            modifiedTime: typeof item.modifiedTime === "string" ? item.modifiedTime : null,
            parents: Array.isArray(item.parents) ? item.parents.map(String) : [],
          });
          if (filesById.size >= maxFiles) break;
        }
      }

      pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : undefined;
    } while (pageToken && filesById.size < maxFiles);
  }

  return Array.from(filesById.values());
}

export async function getDriveQuota(accessToken: string): Promise<DriveStorageQuota | null> {
  const res = await fetch(`${DRIVE_ABOUT_URL}?fields=storageQuota`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const q = data.storageQuota;
  if (!q) return null;
  return {
    usedBytes: Number(q.usage ?? 0),
    limitBytes: q.limit ? Number(q.limit) : null,
    usedInDriveBytes: q.usageInDrive ? Number(q.usageInDrive) : null,
  };
}
