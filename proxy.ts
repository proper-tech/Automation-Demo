import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Send visitors without a session cookie to the login page.
// This only checks that the cookie exists; every page and API route checks the session itself.
export function proxy(req: NextRequest) {
  if (!req.cookies.has("agent_session")) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
