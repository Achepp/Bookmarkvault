import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ensureVaultFolders,
  exchangeDriveCode,
  fetchGoogleUserEmail,
} from "@/lib/google/drive";
import { encryptSecret } from "@/lib/security/crypto";
import { recordAuditEvent } from "@/lib/analytics/audit";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const stateRaw = searchParams.get("state");
  const oauthError = searchParams.get("error");
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;

  if (oauthError) {
    return NextResponse.redirect(`${origin}/settings?drive_error=${encodeURIComponent(oauthError)}`);
  }

  if (!isSupabaseServerConfigured()) {
    return NextResponse.redirect(`${origin}/settings?drive_error=not_configured`);
  }

  const cookieStore = await cookies();
  const storedCsrf = cookieStore.get("bv_drive_oauth_state")?.value;

  let parsedState: { csrf?: string; next?: string } = {};
  try {
    if (stateRaw) {
      parsedState = JSON.parse(Buffer.from(stateRaw, "base64url").toString("utf8"));
    }
  } catch {
    return NextResponse.redirect(`${origin}/settings?drive_error=invalid_state`);
  }

  const nextPath = parsedState.next?.startsWith("/") ? parsedState.next : "/settings";

  if (!storedCsrf || !parsedState.csrf || storedCsrf !== parsedState.csrf || !code) {
    return NextResponse.redirect(`${origin}${nextPath}?drive_error=csrf_mismatch`);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login`);
  }

  try {
    const tokens = await exchangeDriveCode(code);
    const [googleEmail, folders] = await Promise.all([
      fetchGoogleUserEmail(tokens.accessToken),
      ensureVaultFolders(tokens.accessToken),
    ]);

    const admin = createSupabaseAdminClient();
    const { data: existingToken } = await admin
      .from("drive_tokens")
      .select("id, encrypted_refresh_token")
      .eq("user_id", user.id)
      .maybeSingle();

    const tokenRef = existingToken?.id ?? `drv_${crypto.randomUUID()}`;
    const encryptedRefresh = tokens.refreshToken
      ? encryptSecret(tokens.refreshToken)
      : existingToken?.encrypted_refresh_token ?? null;

    await admin.from("drive_tokens").upsert(
      {
        id: tokenRef,
        user_id: user.id,
        encrypted_access_token: encryptSecret(tokens.accessToken),
        encrypted_refresh_token: encryptedRefresh,
        expires_at: new Date(Date.now() + tokens.expiresIn * 1000).toISOString(),
        scope: tokens.scope,
      },
      { onConflict: "user_id" }
    );

    await admin.from("drive_connections").upsert(
      {
        user_id: user.id,
        google_account_email: googleEmail ?? user.email ?? null,
        root_folder_id: folders.rootFolderId,
        images_folder_id: folders.imagesFolderId,
        files_folder_id: folders.filesFolderId,
        other_folder_id: folders.otherFolderId,
        connection_status: "connected",
        token_reference: tokenRef,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    await recordAuditEvent(user.id, "drive_connected", {
      has_refresh_token: Boolean(encryptedRefresh),
    });

    const response = NextResponse.redirect(`${origin}${nextPath}?drive_connected=1`);
    response.cookies.delete("bv_drive_oauth_state");
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "drive_connect_failed";
    const response = NextResponse.redirect(
      `${origin}${nextPath}?drive_error=${encodeURIComponent(message)}`
    );
    response.cookies.delete("bv_drive_oauth_state");
    return response;
  }
}
