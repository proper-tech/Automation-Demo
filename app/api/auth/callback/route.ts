import { NextRequest, NextResponse } from "next/server";
import {
  appCredentials,
  exchangeCode,
  exchangeLongLived,
  HANDOFF_COOKIE,
  redirectUri,
  STATE_COOKIE,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET ?code&state → exchange for a long-lived user token, hand it to the browser once
// through a short-lived httpOnly cookie (never through the URL).
export async function GET(req: NextRequest) {
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/dashboard/facebook?auth_error=${reason}`, req.url));
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  const q = req.nextUrl.searchParams;
  if (q.get("error")) return fail(q.get("error") === "access_denied" ? "denied" : "facebook");

  const code = q.get("code");
  const state = q.get("state");
  const expected = req.cookies.get(STATE_COOKIE)?.value;
  if (!code || !state || !expected || state !== expected) return fail("state");

  const creds = appCredentials();
  if (!creds) return fail("not_configured");

  try {
    const short = await exchangeCode(creds.appId, creds.appSecret, redirectUri(req), code);
    let token = short.access_token;
    let expiresIn = short.expires_in ?? 0;
    try {
      const long = await exchangeLongLived(creds.appId, creds.appSecret, token);
      token = long.access_token;
      expiresIn = long.expires_in ?? 60 * 24 * 60 * 60;
    } catch {
      /* keep the short-lived token if the upgrade fails */
    }

    const res = NextResponse.redirect(new URL("/dashboard/facebook?auth=ok", req.url));
    res.cookies.delete(STATE_COOKIE);
    res.cookies.set(HANDOFF_COOKIE, JSON.stringify({ token, expiresIn }), {
      httpOnly: true,
      sameSite: "strict",
      secure: req.nextUrl.protocol === "https:",
      path: "/api/auth/session",
      maxAge: 300,
    });
    return res;
  } catch {
    return fail("exchange");
  }
}
