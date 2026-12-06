import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { getValidDriveToken, refreshDriveAccessToken } from "@/lib/google/drive";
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
  source: "cookie" | "primary";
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

export async function listAllConnectedDriveAccounts(): Promise<{
  accounts: ConnectedDriveAccountSummary[];
  cookieAccounts: StoredDriveAccount[];
}> {
  const cookieAccounts = await readCookieDriveAccounts();
  const accounts: ConnectedDriveAccountSummary[] = cookieAccounts.map((acc) => ({
    id: acc.id,
    email: acc.email,
    name: acc.name,
    picture: acc.picture,
    source: "cookie",
  }));

  const seenEmails = new Set(
    cookieAccounts.map((acc) => acc.email.trim().toLowerCase())
  );

  if (isSupabaseServerConfigured()) {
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
      // Ignore Supabase errors so cookie-only Drive accounts still work
    }
  }

  return { accounts, cookieAccounts };
}

export async function resolveDriveAccountToken(
  accountId: string,
  prefetchedCookieAccounts?: StoredDriveAccount[]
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

  const cookieAccounts = prefetchedCookieAccounts ?? (await readCookieDriveAccounts());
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
