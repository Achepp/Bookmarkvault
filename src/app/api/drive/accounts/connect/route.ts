import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildDriveAuthUrl,
  DRIVE_MULTI_SCOPE,
  isGoogleDriveConfigured,
} from "@/lib/google/drive";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const returnTo = searchParams.get("next") || "/drive";
  const safeReturnTo = returnTo.startsWith("/") ? returnTo : "/drive";
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;

  if (!isGoogleDriveConfigured()) {
    return NextResponse.redirect(`${origin}${safeReturnTo}?drive_error=not_configured`);
  }

  const csrfToken = crypto.randomBytes(24).toString("hex");
  const statePayload = Buffer.from(
    JSON.stringify({
      csrf: csrfToken,
      next: safeReturnTo,
      mode: "multi_cookie",
    }),
    "utf8"
  ).toString("base64url");

  const authUrl = buildDriveAuthUrl(statePayload, {
    scope: DRIVE_MULTI_SCOPE,
    prompt: "select_account consent",
  });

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
