import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/crypto";
import { revokeDriveToken } from "@/lib/google/drive";
import { recordAuditEvent } from "@/lib/analytics/audit";

export async function POST() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: tokenRow } = await admin
    .from("drive_tokens")
    .select("encrypted_access_token, encrypted_refresh_token")
    .eq("user_id", user.id)
    .maybeSingle();

  if (tokenRow) {
    try {
      const tokenToRevoke = tokenRow.encrypted_refresh_token
        ? decryptSecret(tokenRow.encrypted_refresh_token)
        : decryptSecret(tokenRow.encrypted_access_token);
      await revokeDriveToken(tokenToRevoke);
    } catch {
      // Proceed with local disconnect even if remote revoke fails
    }

    await admin.from("drive_tokens").delete().eq("user_id", user.id);
  }

  await admin
    .from("drive_connections")
    .upsert(
      {
        user_id: user.id,
        connection_status: "disconnected",
        token_reference: null,
      },
      { onConflict: "user_id" }
    );

  await recordAuditEvent(user.id, "drive_disconnected");

  return NextResponse.json({ ok: true, status: "disconnected" });
}
