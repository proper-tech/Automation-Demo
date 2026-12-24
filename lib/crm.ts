// Clients (leads) and property viewings for each agent.
import crypto from "crypto";
import { insert, patch, type Query, query, type Row, toObject, tx } from "./db";
import { isoOrNull, num, pick, str } from "./input";
import type { Listing } from "./listings";
import { LIMITS } from "./limits";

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
  if (has("name")) out.name = str(input.name, LIMITS.clientName);
  if (has("phone")) out.phone = str(input.phone, LIMITS.phone);
  if (has("need")) out.need = pick(input.need, CLIENT_NEEDS, "buy");
  if (has("propertyType")) out.propertyType = pick(input.propertyType, PROPERTY_TYPES, "");
  if (has("budget")) out.budget = num(input.budget);
  if (has("district")) out.district = str(input.district, LIMITS.district);
  if (has("rooms")) out.rooms = num(input.rooms);
  if (has("stage")) out.stage = pick(input.stage, CLIENT_STAGES, "new");
  if (has("source")) out.source = str(input.source, 60);
  if (has("nextFollowUp")) out.nextFollowUp = isoOrNull(input.nextFollowUp);
  return out;
}

// Clients with their notes, oldest note first.
const SELECT_CLIENTS = `SELECT c.*, COALESCE(
    (SELECT jsonb_agg(jsonb_build_object('at', n.at, 'text', n.text) ORDER BY n.id) FROM client_notes n WHERE n.client_id = c.id),
    '[]'::jsonb) AS notes
  FROM clients c`;
function clientFromRow(r: Row): Client {
  const c = toObject<Client>(r);
  return { ...c, notes: c.notes.map((n) => ({ at: new Date(n.at).toISOString(), text: n.text })) };
}

export async function listClients(ownerId: string) {
  return (await query(`${SELECT_CLIENTS} WHERE c.owner_id = $1 ORDER BY c.updated_at DESC, c.id`, [ownerId])).map(clientFromRow);
}

async function readClient(q: Query, ownerId: string, id: string) {
  const rows = await q(`${SELECT_CLIENTS} WHERE c.id = $1 AND c.owner_id = $2`, [id, ownerId]);
  return rows[0] ? clientFromRow(rows[0]) : null;
}
export const getClient = (ownerId: string, id: string) => readClient(query, ownerId, id);

export function createClient(ownerId: string, input: Record<string, unknown>) {
  const data = sanitizeClient(input);
  if (!data.name) throw new Error("Үйлчлүүлэгчийн нэрийг оруулна уу");
  const note = str(input.note, LIMITS.clientNote);
  return tx(async (q) => {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await insert(q, "clients", { ...data, id, ownerId, createdAt: now, updatedAt: now }); // the table fills in the rest
    if (note) await insert(q, "client_notes", { clientId: id, at: now, text: note });
    return (await readClient(q, ownerId, id))!;
  });
}

export function updateClient(ownerId: string, id: string, input: Record<string, unknown>) {
  const data = sanitizeClient(input);
  if ("name" in data && !data.name) throw new Error("Үйлчлүүлэгчийн нэрийг оруулна уу");
  const note = str(input.note, LIMITS.clientNote);
  return tx(async (q) => {
    const now = new Date().toISOString();
    if (!(await patch(q, "clients", { id, ownerId }, { ...data, updatedAt: now }))) return null;
    if (note) await insert(q, "client_notes", { clientId: id, at: now, text: note });
    return readClient(q, ownerId, id);
  });
}

export async function deleteClient(ownerId: string, id: string) {
  return (await query(`DELETE FROM clients WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, ownerId])).length > 0;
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

// listingId and clientId are "" when there is none, or when it was deleted.
const viewingFromRow = (r: Row): Viewing => ({ ...toObject<Viewing>(r), listingId: r.listing_id ?? "", clientId: r.client_id ?? "" });

export async function listViewings(ownerId: string) {
  return (await query(`SELECT * FROM viewings WHERE owner_id = $1 ORDER BY at, id`, [ownerId])).map(viewingFromRow);
}

// The caller checks that the listing and the client belong to this agent.
export async function createViewing(ownerId: string, input: Record<string, unknown>) {
  const at = isoOrNull(input.at);
  const listingId = str(input.listingId, 60);
  const clientId = str(input.clientId, 60) || null;
  if (!at) throw new Error("Үзлэгийн өдөр, цагийг сонгоно уу");
  if (!listingId) throw new Error("Аль байрыг үзүүлэхээ сонгоно уу");
  const row = await insert(query, "viewings", {
    id: crypto.randomUUID(), ownerId, listingId, clientId, at, status: "scheduled",
    note: str(input.note, LIMITS.viewingNote), createdAt: new Date().toISOString(),
  });
  return viewingFromRow(row!);
}

export async function updateViewing(ownerId: string, id: string, input: Record<string, unknown>) {
  const changes: Partial<Viewing> = {};
  // A value that makes no sense leaves the old one in place.
  if (VIEWING_STATUSES.includes(input.status as Viewing["status"])) changes.status = input.status as Viewing["status"];
  if ("feedback" in input) changes.feedback = str(input.feedback, LIMITS.feedback);
  if ("note" in input) changes.note = str(input.note, LIMITS.viewingNote);
  const at = isoOrNull(input.at);
  if (at) changes.at = at;
  const row = await patch(query, "viewings", { id, ownerId }, changes);
  return row && viewingFromRow(row);
}

export async function deleteViewing(ownerId: string, id: string) {
  return (await query(`DELETE FROM viewings WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, ownerId])).length > 0;
}
