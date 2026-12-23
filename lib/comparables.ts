// Similar listings nearby that an agent found elsewhere and typed in, to compare one of their listings with.
// Entered by hand on purpose: unegui.mn and other listing sites do not allow automatic collection.
import crypto from "crypto";
import { type Point, pointOrNull } from "./geo";
import { LIMITS } from "./limits";
import type { Listing } from "./listings";
import { num, readJson, str, update } from "./store";

const COMPARABLES = "comparables.json";

export type Comparable = {
  id: string;
  agentId: string;
  listingId: string;
  place: string;
  price: number;
  areaSqm: number;
  url: string;
  location?: Point | null; // rows from before the map lack it
  // Copied from the listing: prices in another currency, or rents, cannot be compared if the listing changes later.
  currency: string;
  dealType: Listing["dealType"];
  addedAt: string;
};

export class ComparableError extends Error {}

export async function listComparables(agentId: string) {
  return (await readJson<Comparable[]>(COMPARABLES, [])).filter((c) => c.agentId === agentId);
}

function cleanUrl(v: unknown) {
  const given = str(v, LIMITS.link);
  if (!given) return "";
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(given) ? given : `https://${given}`);
    if ((u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".")) return u.href;
  } catch {
    /* not a link */
  }
  throw new ComparableError("Зарын холбоос буруу байна");
}

export function addComparable(agentId: string, listing: Listing, input: Record<string, unknown>) {
  const place = str(input.place, LIMITS.comparablePlace);
  const price = num(input.price);
  const areaSqm = num(input.areaSqm);
  if (!place) throw new ComparableError("Байршлыг нь бичнэ үү");
  if (!price) throw new ComparableError("Үнийг нь бичнэ үү");
  if (!areaSqm) throw new ComparableError("Талбайг нь бичнэ үү");
  const url = cleanUrl(input.url);
  return update<Comparable, Comparable>(COMPARABLES, (rows) => {
    const mine = rows.filter((c) => c.agentId === agentId && c.listingId === listing.id);
    if (url && mine.some((c) => c.url === url)) throw new ComparableError("Энэ зарыг аль хэдийн нэмсэн байна");
    if (mine.length >= LIMITS.comparablesPerListing) {
      throw new ComparableError(`Нэг зард хамгийн ихдээ ${LIMITS.comparablesPerListing} зар нэмнэ`);
    }
    const c: Comparable = {
      id: crypto.randomUUID(), agentId, listingId: listing.id, place, price, areaSqm, url,
      currency: listing.currency, dealType: listing.dealType, addedAt: new Date().toISOString(),
    };
    rows.push(c);
    return c;
  });
}

export function locateComparable(agentId: string, listingId: string, id: string, location: unknown) {
  const point = pointOrNull(location);
  if (!point) throw new ComparableError("Газрын зураг дээр Монгол доторх цэг сонгоно уу");
  return update<Comparable, boolean>(COMPARABLES, (rows) => {
    const c = rows.find((x) => x.id === id && x.agentId === agentId && x.listingId === listingId);
    if (c) c.location = point;
    return Boolean(c);
  });
}

export function deleteComparable(agentId: string, listingId: string, id: string) {
  return update<Comparable, boolean>(COMPARABLES, (rows) => {
    const i = rows.findIndex((c) => c.id === id && c.agentId === agentId && c.listingId === listingId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
}

export function deleteComparablesOf(listingId: string) {
  return update<Comparable, void>(COMPARABLES, (rows) => {
    const keep = rows.filter((c) => c.listingId !== listingId);
    rows.splice(0, rows.length, ...keep);
  });
}
