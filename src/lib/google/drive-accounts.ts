import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { getValidDriveToken, refreshDriveAccessToken } from "@/lib/google/drive";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createSupabaseServerClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import type { DriveStorageQuota } from "@/types/bookmark";

const INDEX_COOKIE = "bv_gd_index";
const ACCOUNT_COOKIE_PREFIX = "bv_gd_acc_";
const MAX_COOKIE_ACCOUNTS = 10;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days

export interface StoredDriveAccount {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string;
  connectedAt: string;
}

export interface ConnectedDriveAccountSummary {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  source: "db" | "cookie" | "primary";
}

export interface PublicDriveAccount extends ConnectedDriveAccountSummary {
  quota: DriveStorageQuota | null;
}

export function makeAccountId(email: string): string {
  return crypto
    .createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 12);
}

export function isValidAccountId(accountId: string): boolean {
  return accountId === "primary" || /^[a-zA-Z0-9_-]{1,32}$/.test(accountId);
}

function isAdminSupabaseAvailable(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export async function getCurrentUserId(): Promise<string | null> {
  if (!isSupabaseServerConfigured()) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: COOKIE_MAX_AGE,
    path: "/",
  };
}

export async function readCookieDriveAccountIds(): Promise<string[]> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(INDEX_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is string =>
        typeof id === "string" && /^[a-zA-Z0-9_-]{1,32}$/.test(id)
    );
  } catch {
    return [];
  }
}

export async function readCookieDriveAccounts(): Promise<StoredDriveAccount[]> {
  const cookieStore = await cookies();
  const ids = await readCookieDriveAccountIds();
  const accounts: StoredDriveAccount[] = [];

  for (const id of ids) {
    const encrypted = cookieStore.get(`${ACCOUNT_COOKIE_PREFIX}${id}`)?.value;
    if (!encrypted) continue;
    try {
      const json = decryptSecret(encrypted);
      const parsed = JSON.parse(json) as StoredDriveAccount;
      if (parsed?.id && parsed?.email && parsed?.accessToken) {
        accounts.push(parsed);
      }
    } catch {
      // Ignore corrupted or key-mismatched account cookies
    }
  }

  return accounts;
}

export function writeCookieDriveAccount(
  response: NextResponse,
  account: StoredDriveAccount,
  existingIds: string[]
): void {
  const opts = getCookieOptions();
  const nextIds = [
    account.id,
    ...existingIds.filter((id) => id !== account.id),
  ].slice(0, MAX_COOKIE_ACCOUNTS);

  response.cookies.set(
    `${ACCOUNT_COOKIE_PREFIX}${account.id}`,
    encryptSecret(JSON.stringify(account)),
    opts
  );
  response.cookies.set(INDEX_COOKIE, JSON.stringify(nextIds), opts);
}

export function removeCookieDriveAccount(
  response: NextResponse,
  accountId: string,
  existingIds: string[]
): void {
  const opts = getCookieOptions();
  const nextIds = existingIds.filter((id) => id !== accountId);

  response.cookies.delete(`${ACCOUNT_COOKIE_PREFIX}${accountId}`);
  if (nextIds.length === 0) {
    response.cookies.delete(INDEX_COOKIE);
  } else {
    response.cookies.set(INDEX_COOKIE, JSON.stringify(nextIds), opts);
  }
}

export async function readSupabaseDriveAccounts(
  userId: string
): Promise<StoredDriveAccount[]> {
  if (!isAdminSupabaseAvailable()) return [];
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("drive_accounts")
      .select(
        "id, google_email, display_name, avatar_url, encrypted_access_token, encrypted_refresh_token, expires_at, connected_at"
      )
      .eq("user_id", userId)
      .order("connected_at", { ascending: true });

    if (error || !Array.isArray(data)) return [];

    const accounts: StoredDriveAccount[] = [];
    for (const row of data) {
      try {
        const accessToken = decryptSecret(row.encrypted_access_token);
        const refreshToken = row.encrypted_refresh_token
          ? decryptSecret(row.encrypted_refresh_token)
          : null;
        accounts.push({
          id: String(row.id),
          email: String(row.google_email),
          name: row.display_name ? String(row.display_name) : null,
          picture: row.avatar_url ? String(row.avatar_url) : null,
          accessToken,
          refreshToken,
          expiresAt: row.expires_at ? String(row.expires_at) : new Date().toISOString(),
          connectedAt: row.connected_at ? String(row.connected_at) : new Date().toISOString(),
        });
      } catch {
        // Skip rows that cannot be decrypted
      }
    }
    return accounts;
  } catch {
    return [];
  }
}

export async function upsertSupabaseDriveAccount(
  userId: string,
  account: StoredDriveAccount,
  scope?: string
): Promise<boolean> {
  if (!isAdminSupabaseAvailable()) return false;
  try {
    const admin = createSupabaseAdminClient();
    const { data: existingRow } = await admin
      .from("drive_accounts")
      .select("encrypted_refresh_token")
      .eq("user_id", userId)
      .eq("id", account.id)
      .maybeSingle();

    const encryptedRefresh = account.refreshToken
      ? encryptSecret(account.refreshToken)
      : existingRow?.encrypted_refresh_token ?? null;

    const { error } = await admin.from("drive_accounts").upsert(
      {
        id: account.id,
        user_id: userId,
        google_email: account.email,
        display_name: account.name,
        avatar_url: account.picture,
        encrypted_access_token: encryptSecret(account.accessToken),
        encrypted_refresh_token: encryptedRefresh,
        expires_at: account.expiresAt,
        scope: scope ?? null,
        connected_at: account.connectedAt,
      },
      { onConflict: "user_id,id" }
    );

    return !error;
  } catch {
    return false;
  }
}

export async function deleteSupabaseDriveAccount(
  userId: string,
  accountId: string
): Promise<StoredDriveAccount | null> {
  if (!isAdminSupabaseAvailable()) return null;
  try {
    const admin = createSupabaseAdminClient();
    const { data: row } = await admin
      .from("drive_accounts")
      .select(
        "id, google_email, display_name, avatar_url, encrypted_access_token, encrypted_refresh_token, expires_at, connected_at"
      )
      .eq("user_id", userId)
      .eq("id", accountId)
      .maybeSingle();

    let removed: StoredDriveAccount | null = null;
    if (row) {
      try {
        removed = {
          id: String(row.id),
          email: String(row.google_email),
          name: row.display_name ? String(row.display_name) : null,
          picture: row.avatar_url ? String(row.avatar_url) : null,
          accessToken: decryptSecret(row.encrypted_access_token),
          refreshToken: row.encrypted_refresh_token
            ? decryptSecret(row.encrypted_refresh_token)
            : null,
          expiresAt: row.expires_at ? String(row.expires_at) : new Date().toISOString(),
          connectedAt: row.connected_at ? String(row.connected_at) : new Date().toISOString(),
        };
      } catch {
        removed = null;
      }
    }

    await admin
      .from("drive_accounts")
      .delete()
      .eq("user_id", userId)
      .eq("id", accountId);

    return removed;
  } catch {
    return null;
  }
}

export async function listAllConnectedDriveAccounts(): Promise<{
  accounts: ConnectedDriveAccountSummary[];
  dbAccounts: StoredDriveAccount[];
  cookieAccounts: StoredDriveAccount[];
  userId: string | null;
}> {
  const [userId, cookieAccounts] = await Promise.all([
    getCurrentUserId(),
    readCookieDriveAccounts(),
  ]);

  const dbAccounts = userId ? await readSupabaseDriveAccounts(userId) : [];

  // Auto-sync any cookie-only accounts into Supabase drive_accounts so PC & mobile stay in sync
  if (userId && isAdminSupabaseAvailable() && cookieAccounts.length > 0) {
    const dbEmails = new Set(dbAccounts.map((a) => a.email.trim().toLowerCase()));
    for (const cookieAcc of cookieAccounts) {
      if (!dbEmails.has(cookieAcc.email.trim().toLowerCase())) {
        const synced = await upsertSupabaseDriveAccount(userId, cookieAcc);
        if (synced) {
          dbAccounts.push(cookieAcc);
          dbEmails.add(cookieAcc.email.trim().toLowerCase());
        }
      }
    }
  }

  const accounts: ConnectedDriveAccountSummary[] = [];
  const seenEmails = new Set<string>();

  for (const acc of dbAccounts) {
    const key = acc.email.trim().toLowerCase();
    if (seenEmails.has(key)) continue;
    seenEmails.add(key);
    accounts.push({
      id: acc.id,
      email: acc.email,
      name: acc.name,
      picture: acc.picture,
      source: "db",
    });
  }

  for (const acc of cookieAccounts) {
    const key = acc.email.trim().toLowerCase();
    if (seenEmails.has(key)) continue;
    seenEmails.add(key);
    accounts.push({
      id: acc.id,
      email: acc.email,
      name: acc.name,
      picture: acc.picture,
      source: "cookie",
    });
  }

  if (userId && isSupabaseServerConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: conn } = await supabase
          .from("drive_connections")
          .select("google_account_email, connection_status")
          .eq("user_id", user.id)
          .maybeSingle();

        if (conn && conn.connection_status === "connected") {
          const email = conn.google_account_email || user.email || "Primary Drive";
          if (!seenEmails.has(email.trim().toLowerCase())) {
            accounts.unshift({
              id: "primary",
              email,
              name: null,
              picture: null,
              source: "primary",
            });
          }
        }
      }
    } catch {
      // Ignore Supabase errors so cookie/db accounts still work
    }
  }

  return { accounts, dbAccounts, cookieAccounts, userId };
}

export async function resolveDriveAccountToken(
  accountId: string,
  prefetched?: {
    dbAccounts?: StoredDriveAccount[];
    cookieAccounts?: StoredDriveAccount[];
    userId?: string | null;
  }
): Promise<{
  accessToken: string;
  email: string;
  refreshedCookieAccount?: StoredDriveAccount;
}> {
  if (!isValidAccountId(accountId)) {
    throw new Error("Invalid Google Drive account identifier.");
  }

  if (accountId === "primary") {
    if (!isSupabaseServerConfigured()) {
      throw new Error("Primary Supabase Drive connection is not configured.");
    }
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Please sign in to access your primary Drive connection.");
    }
    const [{ data: conn }, accessToken] = await Promise.all([
      supabase
        .from("drive_connections")
        .select("google_account_email")
        .eq("user_id", user.id)
        .maybeSingle(),
      getValidDriveToken(user.id),
    ]);
    return {
      accessToken,
      email: conn?.google_account_email || user.email || "Primary Drive",
    };
  }

  const userId =
    prefetched?.userId !== undefined ? prefetched.userId : await getCurrentUserId();
  const dbAccounts =
    prefetched?.dbAccounts ??
    (userId ? await readSupabaseDriveAccounts(userId) : []);

  const dbAccount = dbAccounts.find((a) => a.id === accountId);
  if (dbAccount) {
    const expiresAtMs = dbAccount.expiresAt
      ? new Date(dbAccount.expiresAt).getTime()
      : 0;
    const isNearExpiry = !expiresAtMs || expiresAtMs - Date.now() < 120_000;
    if (!isNearExpiry) {
      return { accessToken: dbAccount.accessToken, email: dbAccount.email };
    }

    if (!dbAccount.refreshToken) {
      throw new Error(
        `Authorization expired for ${dbAccount.email}. Please reconnect this account.`
      );
    }

    const refreshed = await refreshDriveAccessToken(dbAccount.refreshToken);
    const nextExpiresAt = new Date(
      Date.now() + refreshed.expiresIn * 1000
    ).toISOString();

    if (userId && isAdminSupabaseAvailable()) {
      const admin = createSupabaseAdminClient();
      await admin
        .from("drive_accounts")
        .update({
          encrypted_access_token: encryptSecret(refreshed.accessToken),
          expires_at: nextExpiresAt,
        })
        .eq("user_id", userId)
        .eq("id", dbAccount.id);
    }

    return { accessToken: refreshed.accessToken, email: dbAccount.email };
  }

  const cookieAccounts =
    prefetched?.cookieAccounts ?? (await readCookieDriveAccounts());
  const account = cookieAccounts.find((a) => a.id === accountId);
  if (!account) {
    throw new Error("Google Drive account session not found. Please reconnect.");
  }

  const expiresAtMs = account.expiresAt ? new Date(account.expiresAt).getTime() : 0;
  const isNearExpiry = !expiresAtMs || expiresAtMs - Date.now() < 120_000;
  if (!isNearExpiry) {
    return { accessToken: account.accessToken, email: account.email };
  }

  if (!account.refreshToken) {
    throw new Error(
      `Authorization expired for ${account.email}. Please reconnect this account.`
    );
  }

  const refreshed = await refreshDriveAccessToken(account.refreshToken);
  const updated: StoredDriveAccount = {
    ...account,
    accessToken: refreshed.accessToken,
    expiresAt: new Date(Date.now() + refreshed.expiresIn * 1000).toISOString(),
  };

  return {
    accessToken: updated.accessToken,
    email: updated.email,
    refreshedCookieAccount: updated,
  };
}
