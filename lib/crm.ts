// Clients (leads) and property viewings for each agent.
import crypto from "crypto";
import { db } from "./db";
import { isoOrNull, isUuid, num, pick, str } from "./store";
import type { Listing } from "./listings";

export const CLIENT_NEEDS = ["buy", "rent", "sell", "let"] as const;
export const CLIENT_STAGES = ["new", "contacted", "viewing", "offer", "won", "lost"] as const;
export const VIEWING_STATUSES = ["scheduled", "done", "cancelled"] as const;

export type ClientNeed = (typeof CLIENT_NEEDS)[number];
export type ClientStage = (typeof CLIENT_STAGES)[number];

export type Note = { at: string; text: string };

export type Client = {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  need: ClientNeed;
  propertyType: Listing["propertyType"] | "";
  budget: number | null;
  district: string;
  rooms: number | null;
  stage: ClientStage;
  source: string;
  nextFollowUp: string | null; // ISO date-time
  notes: Note[];
  createdAt: string;
  updatedAt: string;
};

export type Viewing = {
  id: string;
  ownerId: string;
  listingId: string;
  clientId: string;
  at: string; // ISO date-time
  status: (typeof VIEWING_STATUSES)[number];
  note: string;
  feedback: string;
  createdAt: string;
};

const PROPERTY_TYPES = ["apartment", "house", "land", "office", "commercial", ""] as const;

function sanitizeClient(input: Record<string, unknown>) {
  const out: Partial<Client> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(input, k);
  if (has("name")) out.name = str(input.name, 100);
  if (has("phone")) out.phone = str(input.phone, 40);
  if (has("need")) out.need = pick(input.need, CLIENT_NEEDS, "buy");
  if (has("propertyType")) out.propertyType = pick(input.propertyType, PROPERTY_TYPES, "");
  if (has("budget")) out.budget = num(input.budget);
  if (has("district")) out.district = str(input.district, 100);
  if (has("rooms")) out.rooms = num(input.rooms);
  if (has("stage")) out.stage = pick(input.stage, CLIENT_STAGES, "new");
  if (has("source")) out.source = str(input.source, 60);
  if (has("nextFollowUp")) out.nextFollowUp = isoOrNull(input.nextFollowUp);
  return out;
}

export async function listClients(ownerId: string) {
  return db()<Client[]>`select * from clients where owner_id = ${ownerId} order by updated_at desc`;
}

export async function getClient(ownerId: string, id: string) {
  if (!isUuid(id)) return null;
  const [c] = await db()<Client[]>`select * from clients where id = ${id} and owner_id = ${ownerId}`;
  return c ?? null;
}

export async function createClient(ownerId: string, input: Record<string, unknown>) {
  const data = sanitizeClient(input);
  if (!data.name) throw new Error("Үйлчлүүлэгчийн нэрийг оруулна уу");
  const note = str(input.note, 2000);
  const now = new Date().toISOString();
  const c: Client = {
    id: crypto.randomUUID(), ownerId, name: "", phone: "", need: "buy", propertyType: "", budget: null,
    district: "", rooms: null, stage: "new", source: "", nextFollowUp: null, ...data,
    notes: note ? [{ at: now, text: note }] : [], createdAt: now, updatedAt: now,
  };
  const [row] = await db()<Client[]>`
    insert into clients ${db()({ ...c, notes: db().json(c.notes) })} returning *`;
  return row;
}

export async function updateClient(ownerId: string, id: string, input: Record<string, unknown>) {
  const data = sanitizeClient(input);
  if ("name" in data && !data.name) throw new Error("Үйлчлүүлэгчийн нэрийг оруулна уу");
  if (!isUuid(id)) return null;
  const note = str(input.note, 2000);
  const now = new Date().toISOString();
  const sql = db();
  const [c] = await sql<Client[]>`
    update clients set ${sql({ ...data, updatedAt: now })}
      ${note ? sql`, notes = notes || ${sql.json([{ at: now, text: note }])}` : sql``}
    where id = ${id} and owner_id = ${ownerId}
    returning *`;
  return c ?? null;
}

export async function deleteClient(ownerId: string, id: string) {
  if (!isUuid(id)) return false;
  const rows = await db()`delete from clients where id = ${id} and owner_id = ${ownerId} returning id`;
  return rows.length > 0;
}

// Listings of this agent that fit what the client is looking for, best first.
export function matchListings(c: Client, listings: Listing[]) {
  const deal = c.need === "rent" ? "rent" : c.need === "buy" ? "sale" : null;
  if (!deal) return [];
  return listings
    .filter((l) => l.dealType === deal && (l.status === "ready" || l.status === "posted"))
    .map((l) => {
      let score = 0;
      if (c.propertyType && l.propertyType === c.propertyType) score += 3;
      else if (c.propertyType) score -= 3;
      if (c.district && l.district.toLowerCase().includes(c.district.toLowerCase())) score += 2;
      if (c.budget !== null && l.price !== null) score += l.price <= c.budget * 1.05 ? 3 : -4;
      if (c.rooms !== null && l.rooms !== null) score += l.rooms === c.rooms ? 2 : Math.abs(l.rooms - c.rooms) === 1 ? 0 : -2;
      return { l, score };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.l);
}

// ---- Viewings --------------------------------------------------------------------

export async function listViewings(ownerId: string) {
  return db()<Viewing[]>`select * from viewings where owner_id = ${ownerId} order by at`;
}

export async function createViewing(ownerId: string, input: Record<string, unknown>) {
  const at = isoOrNull(input.at);
  const listingId = str(input.listingId, 60);
  const clientId = str(input.clientId, 60);
  if (!at) throw new Error("Үзлэгийн өдөр, цагийг сонгоно уу");
  if (!listingId) throw new Error("Аль байрыг үзүүлэхээ сонгоно уу");
  const v: Viewing = {
    id: crypto.randomUUID(), ownerId, listingId, clientId, at, status: "scheduled",
    note: str(input.note, 1000), feedback: "", createdAt: new Date().toISOString(),
  };
  const [row] = await db()<Viewing[]>`insert into viewings ${db()(v)} returning *`;
  return row;
}

export async function updateViewing(ownerId: string, id: string, input: Record<string, unknown>) {
  if (!isUuid(id)) return null;
  const sql = db();
  const [current] = await sql<Viewing[]>`select * from viewings where id = ${id} and owner_id = ${ownerId}`;
  if (!current) return null;
  const patch: Partial<Viewing> = {};
  if ("status" in input) patch.status = pick(input.status, VIEWING_STATUSES, current.status);
  if ("feedback" in input) patch.feedback = str(input.feedback, 1000);
  if ("note" in input) patch.note = str(input.note, 1000);
  if ("at" in input) patch.at = isoOrNull(input.at) ?? current.at;
  if (!Object.keys(patch).length) return current;
  const [v] = await sql<Viewing[]>`
    update viewings set ${sql(patch)} where id = ${id} and owner_id = ${ownerId} returning *`;
  return v ?? null;
}

export async function deleteViewing(ownerId: string, id: string) {
  if (!isUuid(id)) return false;
  const rows = await db()`delete from viewings where id = ${id} and owner_id = ${ownerId} returning id`;
  return rows.length > 0;
}
