import { NextRequest, NextResponse } from "next/server";
import { appCredentials, loginDialogUrl, redirectUri, STATE_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET → send the user to Facebook's login dialog
export async function GET(req: NextRequest) {
  const toBot = req.nextUrl.searchParams.get("next") === "bot";
  const creds = appCredentials();
  if (!creds) {
    return NextResponse.redirect(new URL(`${toBot ? "/dashboard/bot/settings" : "/dashboard/facebook/manual"}?auth_error=not_configured`, req.url));
  }
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(loginDialogUrl(creds.appId, redirectUri(req), state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: 600,
  });
  // ?next=bot → return to the chatbot page after Facebook
  if (toBot) {
    res.cookies.set("fbpp_oauth_next", "bot", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  } else {
    res.cookies.delete("fbpp_oauth_next");
  }
  return res;
}
