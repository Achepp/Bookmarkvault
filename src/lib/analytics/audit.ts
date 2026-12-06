import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type AuditEventName =
  | "sign_in_success"
  | "drive_connected"
  | "drive_disconnected"
  | "bookmark_created"
  | "upload_started"
  | "upload_completed"
  | "upload_failed"
  | "bookmark_opened"
  | "search_performed"
  | "favorite_toggled";

export async function recordAuditEvent(
  userId: string,
  eventName: AuditEventName,
  metadata: Record<string, string | number | boolean | null> = {}
): Promise<void> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
    const admin = createSupabaseAdminClient();
    await admin.from("audit_events").insert({
      user_id: userId,
      event_name: eventName,
      metadata,
    });
  } catch {
    // Non-blocking audit logging; never fail primary user action.
  }
}
