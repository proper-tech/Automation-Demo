import { after, NextRequest } from "next/server";
import { appOrigin } from "@/lib/auth";
import { handleWebhook } from "@/lib/bot";
import { validFacebookSignature } from "@/lib/crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET → Facebook's one-time check that this URL is ours (Webhooks → Verify and save)
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const expected = process.env.FB_VERIFY_TOKEN?.trim();
  if (expected && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === expected) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

// POST → a comment or message happened on one of the connected Pages
export async function POST(req: NextRequest) {
  const raw = await req.text();
  // Only Facebook knows the app secret, so a valid signature proves the request is genuine.
  if (!validFacebookSignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  // Answer Facebook immediately; do the work afterwards (it retries slow endpoints).
  const base = appOrigin(req);
  after(() => handleWebhook(body as Parameters<typeof handleWebhook>[0], base).catch((err) => console.error("[webhook]", err)));
  return new Response("EVENT_RECEIVED", { status: 200 });
}
