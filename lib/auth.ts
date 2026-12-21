// Facebook Login (OAuth) helpers. Server-side only.
import { GRAPH_BASE, GRAPH_VERSION, GraphError } from "@/lib/graph";

// Posting needs the first three; the Messenger bot and comment auto-reply need the rest.
export const REQUIRED_SCOPES = [
  "pages_show_list",
  "pages_manage_posts",
  "pages_read_engagement",
  "pages_manage_metadata",
  "pages_read_user_content",
  "pages_manage_engagement",
  "pages_messaging",
];

export const STATE_COOKIE = "fbpp_oauth_state";
export const HANDOFF_COOKIE = "fbpp_oauth_handoff";

export function appCredentials() {
  const appId = process.env.FB_APP_ID?.trim();
  const appSecret = process.env.FB_APP_SECRET?.trim();
  return appId && appSecret ? { appId, appSecret } : null;
}

// Where Facebook sends the user back. APP_URL overrides when deployed behind a proxy.
// Public base URL of this app. APP_URL overrides when deployed behind a proxy.
export function appOrigin(req: Request) {
  return process.env.APP_URL?.trim().replace(/\/$/, "") || new URL(req.url).origin;
}

export function redirectUri(req: Request) {
  const base = process.env.APP_URL?.trim().replace(/\/$/, "") || new URL(req.url).origin;
  return `${base}/api/auth/callback`;
}

export function loginDialogUrl(appId: string, redirect: string, state: string) {
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirect,
    state,
    response_type: "code",
  });
  // "Facebook Login for Business" apps use a configuration ID instead of a scope list.
  const configId = process.env.FB_LOGIN_CONFIG_ID?.trim();
  if (configId) params.set("config_id", configId);
  else params.set("scope", REQUIRED_SCOPES.join(","));
  return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params}`;
}

async function oauthToken(params: Record<string, string>) {
  const res = await fetch(`${GRAPH_BASE}/oauth/access_token?${new URLSearchParams(params)}`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new GraphError(data.error?.message || "Токен авах үед алдаа гарлаа", res.status || 400);
  }
  return data as { access_token: string; expires_in?: number };
}

// Authorization code → short-lived user token
export function exchangeCode(appId: string, appSecret: string, redirect: string, code: string) {
  return oauthToken({ client_id: appId, client_secret: appSecret, redirect_uri: redirect, code });
}

// Short-lived user token → long-lived (~60 days) user token
export function exchangeLongLived(appId: string, appSecret: string, userToken: string) {
  return oauthToken({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: userToken,
  });
}
