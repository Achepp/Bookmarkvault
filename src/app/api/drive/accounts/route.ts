import { NextResponse } from "next/server";
import { getDriveQuota, revokeDriveToken } from "@/lib/google/drive";
import {
  listAllConnectedDriveAccounts,
  readCookieDriveAccounts,
  removeCookieDriveAccount,
  resolveDriveAccountToken,
  writeCookieDriveAccount,
  type PublicDriveAccount,
  type StoredDriveAccount,
} from "@/lib/google/drive-accounts";

export async function GET() {
  const { accounts, cookieAccounts } = await listAllConnectedDriveAccounts();
  const refreshedToSave: StoredDriveAccount[] = [];

  const enriched: PublicDriveAccount[] = await Promise.all(
    accounts.map(async (acc) => {
      try {
        const resolved = await resolveDriveAccountToken(acc.id, cookieAccounts);
        if (resolved.refreshedCookieAccount) {
          refreshedToSave.push(resolved.refreshedCookieAccount);
        }
        const quota = await getDriveQuota(resolved.accessToken);
        return { ...acc, quota };
      } catch {
        return { ...acc, quota: null };
      }
    })
  );

  const response = NextResponse.json({ accounts: enriched });
  if (refreshedToSave.length > 0) {
    const existingIds = cookieAccounts.map((a) => a.id);
    for (const acc of refreshedToSave) {
      writeCookieDriveAccount(response, acc, existingIds);
    }
  }
  return response;
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId")?.trim() || "";
  if (!accountId || accountId === "primary") {
    return NextResponse.json(
      { error: "Primary Supabase Drive account must be disconnected from Settings." },
      { status: 400 }
    );
  }

  const cookieAccounts = await readCookieDriveAccounts();
  const target = cookieAccounts.find((a) => a.id === accountId);
  if (target) {
    const token = target.refreshToken || target.accessToken;
    await revokeDriveToken(token);
  }

  const response = NextResponse.json({ ok: true });
  removeCookieDriveAccount(
    response,
    accountId,
    cookieAccounts.map((a) => a.id)
  );
  return response;
}
