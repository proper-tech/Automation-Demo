// Photo file storage.
// With SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set, photos go to a public Supabase Storage bucket
// (SUPABASE_BUCKET, default "listing-photos"), which survives redeploys and works on Vercel.
// Without them, photos are written to data/uploads/ on this server's disk (local development).
import { promises as fs } from "fs";
import path from "path";

export const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

function supabase() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key, bucket: process.env.SUPABASE_BUCKET?.trim() || "listing-photos" };
}

export const usingCloudStorage = () => supabase() !== null;

export async function putFile(name: string, body: Buffer, contentType: string) {
  const s = supabase();
  if (!s) {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOAD_DIR, name), body);
    return;
  }
  const res = await fetch(`${s.url}/storage/v1/object/${s.bucket}/${name}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${s.key}`,
      apikey: s.key,
      "Content-Type": contentType,
      "Cache-Control": "31536000",
      "x-upsert": "true",
    },
    body: new Uint8Array(body),
  });
  if (!res.ok) throw new Error(`Зураг хадгалж чадсангүй (storage ${res.status}): ${await res.text().catch(() => "")}`);
}

export async function getFile(name: string): Promise<Buffer | null> {
  const s = supabase();
  if (!s) {
    try {
      return await fs.readFile(path.join(UPLOAD_DIR, name));
    } catch {
      return null;
    }
  }
  const res = await fetch(`${s.url}/storage/v1/object/${s.bucket}/${name}`, {
    headers: { Authorization: `Bearer ${s.key}`, apikey: s.key },
    cache: "no-store",
  });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

// Public address of a photo in the bucket, or null when photos are on local disk.
export function publicFileUrl(name: string) {
  const s = supabase();
  return s ? `${s.url}/storage/v1/object/public/${s.bucket}/${name}` : null;
}

export async function removeFiles(names: string[]) {
  if (!names.length) return;
  const s = supabase();
  if (!s) {
    await Promise.all(names.map((n) => fs.rm(path.join(UPLOAD_DIR, n), { force: true })));
    return;
  }
  await fetch(`${s.url}/storage/v1/object/${s.bucket}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${s.key}`, apikey: s.key, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: names }),
  }).catch(() => undefined);
}
