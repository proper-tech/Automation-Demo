// Listing store for the agent dashboard.
// Listings live in data/listings.json and photos in data/uploads/ (both git-ignored).
// This is a simple file store for the demo; swap it for a database before going multi-server.
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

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
  images: string[]; // file names under data/uploads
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

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "listings.json");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

export const MAX_IMAGES = 10;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// Serialise writes inside this process so concurrent requests don't clobber the file.
let queue: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Listing[]> {
  try {
    return JSON.parse(await fs.readFile(DB_FILE, "utf8")) as Listing[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function writeAll(list: Listing[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(list, null, 2));
  await fs.rename(tmp, DB_FILE);
}

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[\s,']/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function pick<T extends readonly string[]>(v: unknown, options: T, fallback: T[number]): T[number] {
  return options.includes(v as string) ? (v as T[number]) : fallback;
}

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
  let list = await readAll();
  if (filter.ownerId) list = list.filter((l) => l.ownerId === filter.ownerId);
  if (filter.status && (STATUSES as readonly string[]).includes(filter.status)) {
    list = list.filter((l) => l.status === filter.status);
  }
  const q = filter.q?.trim().toLowerCase();
  if (q) {
    list = list.filter((l) =>
      [l.title, l.district, l.address, l.description, l.agentName].some((s) => s.toLowerCase().includes(q)),
    );
  }
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getListing(id: string) {
  return (await readAll()).find((l) => l.id === id) ?? null;
}

export function createListing(ownerId: string, input: ListingInput, images: string[]) {
  return locked(async () => {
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
    const list = await readAll();
    list.push(listing);
    await writeAll(list);
    return listing;
  });
}

export function updateListing(id: string, patch: ListingInput, images?: string[]) {
  return locked(async () => {
    const list = await readAll();
    const i = list.findIndex((l) => l.id === id);
    if (i < 0) return null;
    const prev = list[i];
    const next: Listing = { ...prev, ...patch, updatedAt: new Date().toISOString() };
    if (images) next.images = images.slice(0, MAX_IMAGES);
    if (patch.status === "posted" && prev.status !== "posted") next.postedAt = next.updatedAt;
    if (patch.status === "sold" && prev.status !== "sold") next.soldAt = next.updatedAt;
    if (patch.status && patch.status !== "sold") next.soldAt = null;
    list[i] = next;
    await writeAll(list);
    const removed = prev.images.filter((f) => !next.images.includes(f));
    await Promise.all(removed.map((f) => fs.rm(path.join(UPLOAD_DIR, f), { force: true })));
    return next;
  });
}

export function deleteListing(id: string) {
  return locked(async () => {
    const list = await readAll();
    const found = list.find((l) => l.id === id);
    if (!found) return false;
    await writeAll(list.filter((l) => l.id !== id));
    await Promise.all(found.images.map((f) => fs.rm(path.join(UPLOAD_DIR, f), { force: true })));
    return true;
  });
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

export async function saveImages(files: File[]) {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const names: string[] = [];
  for (const f of files) {
    const name = `${crypto.randomUUID()}.${EXT[f.type]}`;
    await fs.writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await f.arrayBuffer()));
    names.push(name);
  }
  return names;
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
export function claimUnowned(ownerId: string) {
  return locked(async () => {
    const list = await readAll();
    let changed = false;
    for (const l of list) {
      if (!l.ownerId) {
        l.ownerId = ownerId;
        l.soldPrice ??= null;
        l.commissionPct ??= null;
        l.soldAt ??= null;
        changed = true;
      }
    }
    if (changed) await writeAll(list);
  });
}

// Account deletion: remove every listing of this agent and its photos.
export function deleteListingsOf(ownerId: string) {
  return locked(async () => {
    const list = await readAll();
    const mine = list.filter((l) => l.ownerId === ownerId);
    if (mine.length === 0) return 0;
    await writeAll(list.filter((l) => l.ownerId !== ownerId));
    await Promise.all(
      mine.flatMap((l) => l.images).map((f) => fs.rm(path.join(UPLOAD_DIR, f), { force: true })),
    );
    return mine.length;
  });
}
