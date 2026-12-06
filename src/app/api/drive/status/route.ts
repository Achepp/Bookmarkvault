import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { getDriveQuota, getValidDriveToken } from "@/lib/google/drive";

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({
      configured: false,
      connection: null,
      quota: null,
    });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: connection } = await supabase
    .from("drive_connections")
    .select(
      "id, user_id, google_account_email, root_folder_id, images_folder_id, files_folder_id, other_folder_id, connection_status, connected_at, updated_at"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  let quota = null;
  if (connection && connection.connection_status === "connected") {
    try {
      const accessToken = await getValidDriveToken(user.id);
      quota = await getDriveQuota(accessToken);
    } catch {
      // getValidDriveToken marks connection_status = needs_reconnect on invalid_grant
    }
  }

  return NextResponse.json({
    configured: true,
    connection: connection ?? null,
    quota,
  });
}
