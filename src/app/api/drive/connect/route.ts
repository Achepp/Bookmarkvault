import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { buildDriveAuthUrl, isGoogleDriveConfigured } from "@/lib/google/drive";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const returnTo = searchParams.get("next") || "/settings";
  const safeReturnTo = returnTo.startsWith("/") ? returnTo : "/settings";
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;

  if (!isSupabaseServerConfigured() || !isGoogleDriveConfigured()) {
    return NextResponse.redirect(`${origin}${safeReturnTo}?drive_error=not_configured`);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login?next=${encodeURIComponent(safeReturnTo)}`);
  }

  const csrfToken = crypto.randomBytes(24).toString("hex");
  const statePayload = Buffer.from(
    JSON.stringify({ csrf: csrfToken, next: safeReturnTo }),
    "utf8"
  ).toString("base64url");

  const authUrl = buildDriveAuthUrl(statePayload);
  const response = NextResponse.redirect(authUrl);
  response.cookies.set("bv_drive_oauth_state", csrfToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return response;
}
