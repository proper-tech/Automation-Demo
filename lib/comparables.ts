// Similar listings nearby that an agent found elsewhere and typed in, to compare one of their listings with.
// Entered by hand on purpose: unegui.mn and other listing sites do not allow automatic collection.
import crypto from "crypto";
import { type Point, pointOrNull } from "./geo";
import { LIMITS } from "./limits";
import type { Listing } from "./listings";
import { insert, patch, query, type Row, toObject, tx } from "./db";
import { num, str } from "./input";

export type Comparable = {
  id: string;
  agentId: string;
  listingId: string;
  place: string;
  price: number;
  areaSqm: number;
  url: string;
  location?: Point | null; // set by tapping the map
  // Copied from the listing: prices in another currency, or rents, cannot be compared if the listing changes later.
  currency: string;
  dealType: Listing["dealType"];
  addedAt: string;
};

export class ComparableError extends Error {}

const fromRow = (r: Row) => toObject<Comparable>(r);

export async function listComparables(agentId: string) {
  return (await query(`SELECT * FROM comparables WHERE agent_id = $1 ORDER BY added_at, id`, [agentId])).map(fromRow);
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

export async function addComparable(agentId: string, listing: Listing, input: Record<string, unknown>) {
  const place = str(input.place, LIMITS.comparablePlace);
  const price = num(input.price);
  const areaSqm = num(input.areaSqm);
  if (!place) throw new ComparableError("Байршлыг нь бичнэ үү");
  if (!price) throw new ComparableError("Үнийг нь бичнэ үү");
  if (!areaSqm) throw new ComparableError("Талбайг нь бичнэ үү");
  const url = cleanUrl(input.url);
  return tx(async (q) => {
    const [{ count }] = await q(`SELECT count(*)::int AS count FROM comparables WHERE agent_id = $1 AND listing_id = $2`, [agentId, listing.id]);
    if (count >= LIMITS.comparablesPerListing) {
      throw new ComparableError(`Нэг зард хамгийн ихдээ ${LIMITS.comparablesPerListing} зар нэмнэ`);
    }
    const row = await insert(q, "comparables", {
      id: crypto.randomUUID(), agentId, listingId: listing.id, place, price, areaSqm, url,
      currency: listing.currency, dealType: listing.dealType, addedAt: new Date().toISOString(),
    }, "ON CONFLICT (listing_id, url) WHERE url <> '' DO NOTHING");
    if (!row) throw new ComparableError("Энэ зарыг аль хэдийн нэмсэн байна");
    return fromRow(row);
  });
}

export async function locateComparable(agentId: string, listingId: string, id: string, location: unknown) {
  const point = pointOrNull(location);
  if (!point) throw new ComparableError("Газрын зураг дээр Монгол доторх цэг сонгоно уу");
  return (await patch(query, "comparables", { id, agentId, listingId }, { location: point })) !== null;
}

export async function deleteComparable(agentId: string, listingId: string, id: string) {
  const rows = await query(`DELETE FROM comparables WHERE id = $1 AND agent_id = $2 AND listing_id = $3 RETURNING id`, [id, agentId, listingId]);
  return rows.length > 0;
}
