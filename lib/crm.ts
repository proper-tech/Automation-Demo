// Clients (leads) and property viewings for each agent.
import crypto from "crypto";
import { isoOrNull, num, pick, readJson, str, update } from "./store";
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

const CLIENTS = "clients.json";
const VIEWINGS = "viewings.json";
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
  return (await readJson<Client[]>(CLIENTS, []))
    .filter((c) => c.ownerId === ownerId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getClient(ownerId: string, id: string) {
  return (await readJson<Client[]>(CLIENTS, [])).find((c) => c.id === id && c.ownerId === ownerId) ?? null;
}

export function createClient(ownerId: string, input: Record<string, unknown>) {
  const data = sanitizeClient(input);
  if (!data.name) throw new Error("Үйлчлүүлэгчийн нэрийг оруулна уу");
  const note = str(input.note, 2000);
  return update<Client, Client>(CLIENTS, (rows) => {
    const now = new Date().toISOString();
    const c: Client = {
      id: crypto.randomUUID(), ownerId, name: "", phone: "", need: "buy", propertyType: "", budget: null,
      district: "", rooms: null, stage: "new", source: "", nextFollowUp: null, ...data,
      notes: note ? [{ at: now, text: note }] : [], createdAt: now, updatedAt: now,
    };
    rows.push(c);
    return c;
  });
}

export function updateClient(ownerId: string, id: string, input: Record<string, unknown>) {
  const data = sanitizeClient(input);
  if ("name" in data && !data.name) throw new Error("Үйлчлүүлэгчийн нэрийг оруулна уу");
  const note = str(input.note, 2000);
  return update<Client, Client | null>(CLIENTS, (rows) => {
    const c = rows.find((x) => x.id === id && x.ownerId === ownerId);
    if (!c) return null;
    Object.assign(c, data, { updatedAt: new Date().toISOString() });
    if (note) c.notes.push({ at: c.updatedAt, text: note });
    return c;
  });
}

export function deleteClient(ownerId: string, id: string) {
  return update<Client, boolean>(CLIENTS, (rows) => {
    const i = rows.findIndex((x) => x.id === id && x.ownerId === ownerId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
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
  return (await readJson<Viewing[]>(VIEWINGS, []))
    .filter((v) => v.ownerId === ownerId)
    .sort((a, b) => a.at.localeCompare(b.at));
}

export function createViewing(ownerId: string, input: Record<string, unknown>) {
  const at = isoOrNull(input.at);
  const listingId = str(input.listingId, 60);
  const clientId = str(input.clientId, 60);
  if (!at) throw new Error("Үзлэгийн өдөр, цагийг сонгоно уу");
  if (!listingId) throw new Error("Аль байрыг үзүүлэхээ сонгоно уу");
  return update<Viewing, Viewing>(VIEWINGS, (rows) => {
    const v: Viewing = {
      id: crypto.randomUUID(), ownerId, listingId, clientId, at, status: "scheduled",
      note: str(input.note, 1000), feedback: "", createdAt: new Date().toISOString(),
    };
    rows.push(v);
    return v;
  });
}

export function updateViewing(ownerId: string, id: string, input: Record<string, unknown>) {
  return update<Viewing, Viewing | null>(VIEWINGS, (rows) => {
    const v = rows.find((x) => x.id === id && x.ownerId === ownerId);
    if (!v) return null;
    if ("status" in input) v.status = pick(input.status, VIEWING_STATUSES, v.status);
    if ("feedback" in input) v.feedback = str(input.feedback, 1000);
    if ("note" in input) v.note = str(input.note, 1000);
    if ("at" in input) v.at = isoOrNull(input.at) ?? v.at;
    return v;
  });
}

export function deleteViewing(ownerId: string, id: string) {
  return update<Viewing, boolean>(VIEWINGS, (rows) => {
    const i = rows.findIndex((x) => x.id === id && x.ownerId === ownerId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
}

// Account deletion: remove all clients and viewings of this agent.
export async function deleteCrmOf(ownerId: string) {
  for (const file of [CLIENTS, VIEWINGS]) {
    await update<{ ownerId: string }, void>(file, (rows) => {
      const keep = rows.filter((r) => r.ownerId !== ownerId);
      rows.length = 0;
      rows.push(...keep);
    });
  }
}
