// Server-side helpers for calling the Facebook Graph API.
// Tokens are always sent in the Authorization header or request body, never in our own URLs.

export const GRAPH_VERSION = process.env.FB_GRAPH_VERSION || "v26.0";
// FB_GRAPH_URL exists so tests can point the app at a mock server.
const GRAPH_HOST = (process.env.FB_GRAPH_URL || "https://graph.facebook.com").replace(/\/$/, "");
export const GRAPH_BASE = `${GRAPH_HOST}/${GRAPH_VERSION}`;

export class GraphError extends Error {
  status: number;
  code?: number;
  constructor(message: string, status: number, code?: number) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parse(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const e = data?.error ?? {};
    throw new GraphError(
      e.error_user_msg || e.message || `Graph API алдаа (${res.status})`,
      res.status || 400,
      e.code,
    );
  }
  return data;
}

export async function graphGet(path: string, token: string, params: Record<string, string> = {}) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${GRAPH_BASE}/${path}${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parse(res);
}

export async function graphPost(path: string, token: string, body: URLSearchParams | FormData) {
  const res = await fetch(`${GRAPH_BASE}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  return parse(res);
}

// JSON request (Messenger Send API and Messenger Profile API)
export async function graphJson(method: "POST" | "DELETE", path: string, token: string, body: unknown) {
  const res = await fetch(`${GRAPH_BASE}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parse(res);
}

export async function graphDelete(path: string, token: string) {
  const res = await fetch(`${GRAPH_BASE}/${path}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parse(res);
}

export function errorResponse(err: unknown) {
  if (err instanceof GraphError) {
    return Response.json({ error: err.message, code: err.code }, { status: err.status });
  }
  const msg = err instanceof Error ? err.message : "Тодорхойгүй алдаа";
  return Response.json({ error: msg }, { status: 500 });
}

// Scheduling window per Pages API docs: 10 minutes to 30 days ahead.
export const MIN_SCHEDULE_SEC = 10 * 60;
export const MAX_SCHEDULE_SEC = 30 * 24 * 60 * 60;
