// Encryption for stored Facebook Page tokens and verification of Facebook webhook signatures.
// Server-side only.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "crypto";

// APP_SECRET is the key for stored tokens. If it is not set, the Facebook app secret is used,
// so changing either one makes stored Page tokens unreadable (agents then reconnect Facebook).
function masterSecret() {
  const secret = process.env.APP_SECRET?.trim() || process.env.FB_APP_SECRET?.trim();
  if (!secret) throw new Error("APP_SECRET эсвэл FB_APP_SECRET тохируулаагүй байна");
  return secret;
}

function key(purpose: string) {
  return createHmac("sha256", masterSecret()).update(purpose).digest();
}

const b64 = (buf: Buffer) => buf.toString("base64url");

// AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext>
export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("token-encryption"), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${b64(iv)}.${b64(cipher.getAuthTag())}.${b64(ct)}`;
}

export function decrypt(value: string) {
  const [v, iv, tag, ct] = value.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Шифрлэсэн утга буруу");
  const decipher = createDecipheriv("aes-256-gcm", key("token-encryption"), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

// Facebook signs every webhook body with the app secret: X-Hub-Signature-256: sha256=<hex>
export function validFacebookSignature(rawBody: string, header: string | null) {
  const secret = process.env.FB_APP_SECRET?.trim();
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  let given: Buffer;
  try {
    given = Buffer.from(header.slice(7), "hex");
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}
