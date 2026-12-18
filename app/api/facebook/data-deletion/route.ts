import { appCredentials } from "@/lib/auth";
import { recordFacebookDeletion } from "@/lib/deletion";
import { parseSignedRequest } from "@/lib/fbSignedRequest";

export const dynamic = "force-dynamic";

// Meta "Data Deletion Request Callback".
// Meta POSTs form data { signed_request } when a person removes the app in their Facebook
// settings and asks for their data to be deleted. We answer with a status URL and a code.
export async function POST(req: Request) {
  const creds = appCredentials();
  if (!creds) return Response.json({ error: "Facebook app is not configured" }, { status: 500 });

  let signed = "";
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    signed = String((await req.json().catch(() => ({}))).signed_request ?? "");
  } else {
    signed = String((await req.formData().catch(() => null))?.get("signed_request") ?? "");
  }
  const data = signed ? parseSignedRequest(signed, creds.appSecret) : null;
  if (!data?.user_id) return Response.json({ error: "Invalid signed_request" }, { status: 400 });

  const row = await recordFacebookDeletion(String(data.user_id));
  const base = process.env.APP_URL?.trim().replace(/\/$/, "") || new URL(req.url).origin;
  return Response.json({
    url: `${base}/data-deletion?code=${row.code}`,
    confirmation_code: row.code,
  });
}
