// Listing photos, stored in the database (table "uploads") so they survive on serverless hosting.
import crypto from "crypto";
import sharp from "sharp";
import { query } from "./db";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const MAX_IMAGES = 10;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
// Photos are scaled down to this before they are stored, which keeps the database small.
const MAX_SIDE = 2560;

export function checkImages(files: File[]): string | null {
  for (const f of files) {
    if (!EXT[f.type]) return `${f.name}: JPG, PNG, WEBP эсвэл GIF зураг оруулна уу`;
    if (f.size > MAX_IMAGE_BYTES) return `${f.name} 10MB-аас том байна`;
  }
  return null;
}

// File names we generate are always uuid.ext; anything else is rejected.
export function isUploadName(name: string) {
  return /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(name);
}

export function contentType(name: string) {
  const ext = name.split(".").pop();
  return Object.entries(EXT).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
}

// Fix rotation and cap the size, keeping the format. Falls back to the original bytes if that fails.
async function shrink(buf: Buffer, type: string): Promise<Buffer> {
  if (type === "image/gif") return buf;
  try {
    const img = sharp(buf).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true });
    const out =
      type === "image/png" ? await img.png().toBuffer()
      : type === "image/webp" ? await img.webp({ quality: 88 }).toBuffer()
      : await img.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    return out.length < buf.length ? out : buf;
  } catch {
    return buf;
  }
}

// The wide picture on a Messenger card (1.91 : 1). Null when the photo can't be read.
export const cardImage = (buf: Buffer) =>
  sharp(buf).resize({ width: 800, height: 419, fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer().catch(() => null);

// Facebook does not take WebP, and large PNGs come out blurry, so everything goes there as JPEG.
export async function facebookPhoto(name: string, buf: Buffer): Promise<Buffer> {
  return name.endsWith(".jpg") ? buf : sharp(buf).flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
}

export async function putUpload(name: string, type: string, data: Buffer) {
  await query(`INSERT INTO uploads (name, content_type, data) VALUES ($1, $2, $3)`, [name, type, data]);
}

export async function saveImages(files: File[]) {
  const names: string[] = [];
  for (const f of files) {
    const name = `${crypto.randomUUID()}.${EXT[f.type]}`;
    await putUpload(name, f.type, await shrink(Buffer.from(await f.arrayBuffer()), f.type));
    names.push(name);
  }
  return names;
}

export async function readUpload(name: string): Promise<Buffer | null> {
  if (!isUploadName(name)) return null;
  const rows = await query(`SELECT data FROM uploads WHERE name = $1`, [name]);
  return rows[0] ? Buffer.from(rows[0].data) : null;
}

// Which of these names exist?
export async function existingNames(names: string[]): Promise<string[]> {
  const ok = names.filter(isUploadName);
  if (ok.length === 0) return [];
  const rows = await query(`SELECT name FROM uploads WHERE name = ANY($1::text[])`, [ok]);
  const have = new Set(rows.map((r) => r.name as string));
  return ok.filter((n) => have.has(n));
}

export async function deleteUploads(names: string[]) {
  const ok = names.filter(isUploadName);
  if (ok.length > 0) await query(`DELETE FROM uploads WHERE name = ANY($1::text[])`, [ok]);
}
