import { after, NextRequest, NextResponse } from "next/server";
import {
  appCredentials,
  exchangeCode,
  exchangeLongLived,
  HANDOFF_COOKIE,
  redirectUri,
  STATE_COOKIE,
} from "@/lib/auth";
import { autopostLater } from "@/lib/autopost";
import { requeueAfterConnect } from "@/lib/autopostQueue";
import { syncAgentPages } from "@/lib/fbPages";
import { graphGet } from "@/lib/graph";
import { currentAgent } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // listings that waited for this go out after the answer

const NEXT_COOKIE = "fbpp_oauth_next";

type FbPage = { id: string; name: string; access_token: string; picture?: { data?: { url?: string } } };

// Keep the agent's Pages on the server (tokens encrypted) so the chatbot can answer while nobody is logged in.
// Only done with a long-lived user token, because only then do the Page tokens not expire.
async function rememberPages(agentId: string, userToken: string) {
  const pages: FbPage[] = [];
  let after: string | undefined;
  for (let i = 0; i < 10; i++) {
    const params: Record<string, string> = { fields: "id,name,access_token,picture.type(square){url}", limit: "100" };
    if (after) params.after = after;
    const data = await graphGet("me/accounts", userToken, params);
    pages.push(...(data.data ?? []));
    after = data.paging?.cursors?.after;
    if (!data.paging?.next) break;
  }
  await syncAgentPages(
    agentId,
    pages
      .filter((p) => p.id && p.access_token)
      .map((p) => ({ id: String(p.id), name: p.name, pictureUrl: p.picture?.data?.url ?? null, token: p.access_token })),
  );
}

// GET ?code&state → exchange for a long-lived user token, hand it to the browser once
// through a short-lived httpOnly cookie (never through the URL).
export async function GET(req: NextRequest) {
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/dashboard/facebook/manual?auth_error=${reason}`, req.url));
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
    let longLived = false;
    try {
      const long = await exchangeLongLived(creds.appId, creds.appSecret, token);
      token = long.access_token;
      expiresIn = long.expires_in ?? 60 * 24 * 60 * 60;
      longLived = true;
    } catch {
      /* keep the short-lived token if the upgrade fails */
    }

    let stored = false;
    if (longLived) {
      try {
        const agent = await currentAgent();
        if (agent) {
          await rememberPages(agent.id, token);
          stored = true;
          await requeueAfterConnect(agent.id);
          after(autopostLater({ ownerId: agent.id }));
        }
      } catch (err) {
        console.error("[auth] could not store Pages for the chatbot:", err);
      }
    }

    // Go back to the page it was started from.
    const next = req.cookies.get(NEXT_COOKIE)?.value;
    const target =
      next === "bot" ? `/dashboard/bot/settings?connected=${stored ? "1" : "0"}`
      : next === "facebook" ? `/dashboard/facebook?connected=${stored ? "1" : "0"}`
      : "/dashboard/facebook/manual?auth=ok";
    const res = NextResponse.redirect(new URL(target, req.url));
    res.cookies.delete(STATE_COOKIE);
    res.cookies.delete(NEXT_COOKIE);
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
