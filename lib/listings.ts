// Listing store for the agent dashboard.
// Listings live in the PostgreSQL "listings" table; photos in file storage (lib/files.ts),
// with one row per photo in "photos" recording which agent uploaded it.
import crypto from "crypto";
import { db } from "./db";
import { putFile, removeFiles } from "./files";
import { isUuid, num, pick, str } from "./store";

export const DEAL_TYPES = ["sale", "rent"] as const;
export const PROPERTY_TYPES = ["apartment", "house", "land", "office", "commercial"] as const;
export const STATUSES = ["draft", "ready", "posted", "sold"] as const;

export type DealType = (typeof DEAL_TYPES)[number];
export type PropertyType = (typeof PROPERTY_TYPES)[number];
export type Status = (typeof STATUSES)[number];

export type Listing = {
  id: string;
  ownerId: string;
  title: string;
  dealType: DealType;
  propertyType: PropertyType;
  price: number | null;
  currency: string;
  district: string;
  address: string;
  areaSqm: number | null;
  rooms: number | null;
  bathrooms: number | null;
  floor: string;
  yearBuilt: number | null;
  description: string;
  features: string[];
  images: string[]; // photo file names (see lib/files.ts)
  agentName: string;
  agentPhone: string;
  status: Status;
  postedAt: string | null;
  // Filled in when the deal closes.
  soldPrice: number | null;
  commissionPct: number | null;
  soldAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ListingInput = Partial<Omit<Listing, "id" | "ownerId" | "createdAt" | "updatedAt" | "soldAt">>;

export const MAX_IMAGES = 10;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// Clean up untrusted input. Only keys present in `input` are returned, so this works for patches too.
export function sanitize(input: Record<string, unknown>): ListingInput {
  const out: ListingInput = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(input, k);
  if (has("title")) out.title = str(input.title, 150);
  if (has("dealType")) out.dealType = pick(input.dealType, DEAL_TYPES, "sale");
  if (has("propertyType")) out.propertyType = pick(input.propertyType, PROPERTY_TYPES, "apartment");
  if (has("price")) out.price = num(input.price);
  if (has("currency")) out.currency = str(input.currency, 8).toUpperCase() || "MNT";
  if (has("district")) out.district = str(input.district, 100);
  if (has("address")) out.address = str(input.address, 300);
  if (has("areaSqm")) out.areaSqm = num(input.areaSqm);
  if (has("rooms")) out.rooms = num(input.rooms);
  if (has("bathrooms")) out.bathrooms = num(input.bathrooms);
  if (has("floor")) out.floor = str(input.floor, 30);
  if (has("yearBuilt")) out.yearBuilt = num(input.yearBuilt);
  if (has("description")) out.description = str(input.description, 5000);
  if (has("features")) {
    const raw = Array.isArray(input.features) ? input.features : String(input.features ?? "").split(/[,\n]/);
    out.features = raw.map((f) => str(f, 60)).filter(Boolean).slice(0, 30);
  }
  if (has("agentName")) out.agentName = str(input.agentName, 100);
  if (has("agentPhone")) out.agentPhone = str(input.agentPhone, 40);
  if (has("status")) out.status = pick(input.status, STATUSES, "draft");
  if (has("soldPrice")) out.soldPrice = num(input.soldPrice);
  if (has("commissionPct")) {
    const c = num(input.commissionPct);
    out.commissionPct = c === null ? null : Math.min(c, 100);
  }
  return out;
}

// ownerId: one agent's listings; omit only for the Facebook automation, which sees all agents.
export async function listListings(filter: { ownerId?: string; status?: string; q?: string } = {}) {
  const sql = db();
  const status = filter.status && (STATUSES as readonly string[]).includes(filter.status) ? filter.status : null;
  const q = filter.q?.trim().toLowerCase();
  const like = q ? `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  return sql<Listing[]>`
    select * from listings
    where true
      ${filter.ownerId ? sql`and owner_id = ${filter.ownerId}` : sql``}
      ${status ? sql`and status = ${status}` : sql``}
      ${like ? sql`and (lower(title) like ${like} or lower(district) like ${like} or lower(address) like ${like}
                  or lower(description) like ${like} or lower(agent_name) like ${like})` : sql``}
    order by updated_at desc`;
}

export async function getListing(id: string) {
  if (!isUuid(id)) return null;
  const [l] = await db()<Listing[]>`select * from listings where id = ${id}`;
  return l ?? null;
}

export async function createListing(ownerId: string, input: ListingInput, images: string[]) {
  const now = new Date().toISOString();
  const listing: Listing = {
    id: crypto.randomUUID(),
    ownerId,
    title: "",
    dealType: "sale",
    propertyType: "apartment",
    price: null,
    currency: "MNT",
    district: "",
    address: "",
    areaSqm: null,
    rooms: null,
    bathrooms: null,
    floor: "",
    yearBuilt: null,
    description: "",
    features: [],
    agentName: "",
    agentPhone: "",
    status: "draft",
    soldPrice: null,
    commissionPct: null,
    ...input,
    soldAt: input.status === "sold" ? now : null,
    images: images.slice(0, MAX_IMAGES),
    postedAt: input.status === "posted" ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  const [row] = await db()<Listing[]>`insert into listings ${db()(listing)} returning *`;
  return row;
}

export async function updateListing(id: string, patch: ListingInput, images?: string[]) {
  const sql = db();
  const result = await sql.begin(async (tx) => {
    const [prev] = await tx<Listing[]>`select * from listings where id = ${id} for update`;
    if (!prev) return null;
    const changes: Partial<Listing> = { ...patch, updatedAt: new Date().toISOString() };
    delete (changes as Record<string, unknown>).soldAt;
    if (images) changes.images = images.slice(0, MAX_IMAGES);
    if (patch.status === "posted" && prev.status !== "posted") changes.postedAt = changes.updatedAt;
    if (patch.status === "sold" && prev.status !== "sold") changes.soldAt = changes.updatedAt;
    if (patch.status && patch.status !== "sold") changes.soldAt = null;
    const [next] = await tx<Listing[]>`update listings set ${tx(changes)} where id = ${id} returning *`;
    return { prev, next };
  });
  if (!result) return null;
  await deletePhotos(result.prev.images.filter((f) => !result.next.images.includes(f)));
  return result.next;
}

export async function deleteListing(id: string) {
  const [found] = await db()<Listing[]>`delete from listings where id = ${id} returning *`;
  if (!found) return false;
  await deletePhotos(found.images);
  return true;
}

// Removes photo files no listing uses any more.
async function deletePhotos(names: string[]) {
  if (!names.length) return;
  const stillUsed = await db()<{ name: string }[]>`
    select unnest(images) as name from listings where images && ${names}::text[]`;
  const gone = names.filter((n) => !stillUsed.some((u) => u.name === n));
  if (!gone.length) return;
  await db()`delete from photos where name in ${db()(gone)}`;
  await removeFiles(gone);
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function checkImages(files: File[]): string | null {
  for (const f of files) {
    if (!EXT[f.type]) return `${f.name}: JPG, PNG, WEBP эсвэл GIF зураг оруулна уу`;
    if (f.size > MAX_IMAGE_BYTES) return `${f.name} 10MB-аас том байна`;
  }
  return null;
}

export async function saveImages(ownerId: string, files: File[]) {
  const names: string[] = [];
  for (const f of files) {
    const name = `${crypto.randomUUID()}.${EXT[f.type]}`;
    await savePhoto(ownerId, name, Buffer.from(await f.arrayBuffer()));
    names.push(name);
  }
  return names;
}

export async function savePhoto(ownerId: string, name: string, body: Buffer) {
  await putFile(name, body, contentType(name));
  await db()`insert into photos ${db()({ name, ownerId })} on conflict (name) do nothing`;
}

// Of the photo names a client sent, the ones this agent really uploaded, in the same order.
export async function ownedPhotos(ownerId: string, names: unknown) {
  if (!Array.isArray(names)) return [];
  const asked = names.filter((n): n is string => typeof n === "string" && isUploadName(n));
  if (!asked.length) return [];
  const rows = await db()<{ name: string }[]>`
    select name from photos where owner_id = ${ownerId} and name in ${db()(asked)}`;
  const ok = new Set(rows.map((r) => r.name));
  return asked.filter((n, i) => ok.has(n) && asked.indexOf(n) === i);
}

// File names we generate are always uuid.ext; anything else is rejected (prevents path traversal).
export function isUploadName(name: string) {
  return /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(name);
}

export function contentType(name: string) {
  const ext = name.split(".").pop();
  return Object.entries(EXT).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
}

// Listings made before accounts existed belong to the first agent who signs up.
export async function claimUnowned(ownerId: string) {
  await db()`update listings set owner_id = ${ownerId} where owner_id is null`;
}
