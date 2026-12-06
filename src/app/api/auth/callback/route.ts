import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { recordAuditEvent } from "@/lib/analytics/audit";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = searchParams.get("next") || "/";
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;

  if (!isSupabaseServerConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      return NextResponse.redirect(`${origin}/login?error=auth_exchange_failed`);
    }

    await recordAuditEvent(data.user.id, "sign_in_success", {
      provider: String(data.user.app_metadata?.provider || "oauth"),
    });

    // Check whether privacy has been accepted or Drive connected for onboarding routing
    const { data: profile } = await supabase
      .from("profiles")
      .select("accepted_privacy_at")
      .eq("id", data.user.id)
      .maybeSingle();

    const safeNext = nextPath.startsWith("/") ? nextPath : "/";
    if (!profile?.accepted_privacy_at) {
      return NextResponse.redirect(`${origin}/onboarding`);
    }

    return NextResponse.redirect(`${origin}${safeNext}`);
  } catch {
    return NextResponse.redirect(`${origin}/login?error=callback_error`);
  }
}
