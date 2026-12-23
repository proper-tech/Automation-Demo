// Listing store for the agent dashboard.
// Listings are the "listings.json" collection in the database (lib/store.ts); photos are in lib/uploads.ts.
import crypto from "crypto";
import { deleteComparablesOf } from "./comparables";
import { type Point, pointOrNull } from "./geo";
import { LIMITS } from "./limits";
import { deleteOpens } from "./linkOpens";
import { readJson, update } from "./store";
import { deleteUploads, MAX_IMAGES } from "./uploads";
import { normalizePagePost } from "./sharing";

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
  // Point on the map, set by the agent. Older rows lack it.
  location?: Point | null;
  areaSqm: number | null;
  rooms: number | null;
  bathrooms: number | null;
  floor: string;
  yearBuilt: number | null;
  description: string;
  features: string[];
  images: string[]; // upload names (lib/uploads.ts)
  agentName: string;
  agentPhone: string;
  status: Status;
  postedAt: string | null;
  // Link to this listing's post on the office Facebook Page. Agents share it into their groups.
  // Set by the posting automation ("pagePostUrl" or "pagePostId"), or pasted once by the agent. Older rows lack it.
  pagePostUrl?: string;
  // Filled in when the deal closes.
  soldPrice: number | null;
  commissionPct: number | null;
  soldAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ListingInput = Partial<Omit<Listing, "id" | "ownerId" | "createdAt" | "updatedAt" | "soldAt">>;

const LISTINGS = "listings.json";

export { checkImages, contentType, isUploadName, MAX_IMAGE_BYTES, MAX_IMAGES, saveImages } from "./uploads";

const readAll = () => readJson<Listing[]>(LISTINGS, []);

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
  if (has("title")) out.title = str(input.title, LIMITS.title);
  if (has("dealType")) out.dealType = pick(input.dealType, DEAL_TYPES, "sale");
  if (has("propertyType")) out.propertyType = pick(input.propertyType, PROPERTY_TYPES, "apartment");
  if (has("price")) out.price = num(input.price);
  if (has("currency")) out.currency = str(input.currency, 8).toUpperCase() || "MNT";
  if (has("district")) out.district = str(input.district, LIMITS.district);
  if (has("address")) out.address = str(input.address, LIMITS.address);
  if (has("location")) out.location = pointOrNull(input.location);
  if (has("areaSqm")) out.areaSqm = num(input.areaSqm);
  if (has("rooms")) out.rooms = num(input.rooms);
  if (has("bathrooms")) out.bathrooms = num(input.bathrooms);
  if (has("floor")) out.floor = str(input.floor, LIMITS.floor);
  if (has("yearBuilt")) out.yearBuilt = num(input.yearBuilt);
  if (has("description")) out.description = str(input.description, LIMITS.description);
  if (has("features")) {
    const raw = Array.isArray(input.features) ? input.features : String(input.features ?? "").split(/[,\n]/);
    out.features = raw.map((f) => str(f, 60)).filter(Boolean).slice(0, 30);
  }
  if (has("agentName")) out.agentName = str(input.agentName, LIMITS.agentName);
  if (has("agentPhone")) out.agentPhone = str(input.agentPhone, LIMITS.phone);
  if (has("status")) out.status = pick(input.status, STATUSES, "draft");
  if (has("pagePostUrl")) out.pagePostUrl = normalizePagePost(input.pagePostUrl) ?? "";
  if (has("pagePostId")) out.pagePostUrl = normalizePagePost(input.pagePostId) ?? out.pagePostUrl ?? "";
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
  return update<Listing, Listing>(LISTINGS, (list) => {
    list.push(listing);
    return listing;
  });
}

export async function updateListing(id: string, patch: ListingInput, images?: string[]) {
  const result = await update<Listing, { next: Listing; removed: string[] } | null>(LISTINGS, (list) => {
    const i = list.findIndex((l) => l.id === id);
    if (i < 0) return null;
    const prev = list[i];
    const next: Listing = { ...prev, ...patch, updatedAt: new Date().toISOString() };
    if (images) next.images = images.slice(0, MAX_IMAGES);
    if (patch.status === "posted" && prev.status !== "posted") next.postedAt = next.updatedAt;
    if (patch.status === "sold" && prev.status !== "sold") next.soldAt = next.updatedAt;
    if (patch.status && patch.status !== "sold") next.soldAt = null;
    list[i] = next;
    return { next, removed: prev.images.filter((f) => !next.images.includes(f)) };
  });
  if (!result) return null;
  await deleteUploads(result.removed);
  return result.next;
}

export async function deleteListing(id: string) {
  const images = await update<Listing, string[] | null>(LISTINGS, (list) => {
    const i = list.findIndex((l) => l.id === id);
    if (i < 0) return null;
    return list.splice(i, 1)[0].images;
  });
  if (!images) return false;
  await deleteUploads(images);
  await deleteOpens([id]);
  await deleteComparablesOf(id);
  return true;
}

// Listings made before accounts existed belong to the first agent who signs up.
export function claimUnowned(ownerId: string) {
  return update<Listing, void>(LISTINGS, (list) => {
    for (const l of list) {
      if (!l.ownerId) {
        l.ownerId = ownerId;
        l.soldPrice ??= null;
        l.commissionPct ??= null;
        l.soldAt ??= null;
      }
    }
  });
}
