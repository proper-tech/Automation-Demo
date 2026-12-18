// Verifies the signed_request Meta sends to the data deletion callback.
// Format: base64url(HMAC-SHA256 signature) + "." + base64url(JSON payload), signed with the App Secret.
import crypto from "crypto";

export type SignedRequest = { user_id?: string; algorithm?: string; issued_at?: number };

export function parseSignedRequest(signed: string, appSecret: string): SignedRequest | null {
  const [sigPart, payloadPart] = signed.split(".", 2);
  if (!sigPart || !payloadPart) return null;
  const sig = Buffer.from(sigPart, "base64url");
  const want = crypto.createHmac("sha256", appSecret).update(payloadPart).digest();
  if (sig.length !== want.length || !crypto.timingSafeEqual(sig, want)) return null;
  try {
    const data = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as SignedRequest;
    if (data.algorithm && data.algorithm.toUpperCase() !== "HMAC-SHA256") return null;
    return data;
  } catch {
    return null;
  }
}
