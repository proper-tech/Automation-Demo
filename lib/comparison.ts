// How a listing's price compares with its district's official average and with similar listings nearby.
// Every number is worked out here from real records. The AI (lib/ai.ts) only puts the result into words.
import type { Comparable } from "./comparables";
import { coveredDistrict, type DistrictPrices } from "./districtPrices";
import { type Point, startPoint } from "./geo";
import type { Listing } from "./listings";

// Fewer nearby listings than this say little about the area, so no conclusion is shown.
export const MIN_NEARBY = 3;
// Asking prices move: older entries stay in the list but no longer count.
export const NEARBY_MAX_DAYS = 90;

export type Reference = { label: string; value: number; diffPct: number };
export type NearbyItem = { id: string; place: string; price: number; areaSqm: number; url: string; perSqm: number; addedAt: string; counts: boolean; location: Point | null };
export type Comparison = {
  listingId: string;
  currency: string;
  rent: boolean;
  perSqm: number | null;
  price: number | null;
  location: Point | null;
  mapStart: Point; // what the map shows before any point is set
  // unit: what the values are for. Either refs has rows (and reason is null), or reason says in plain words why not.
  district: { name: string; month: string; unit: "sqm" | "month"; refs: Reference[]; reason: null } | { refs: []; reason: string };
  nearby: { items: NearbyItem[]; median: number | null; diffPct: number | null; needed: number };
};

const diff = (mine: number, ref: number) => Math.round(((mine - ref) / ref) * 100);

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const none = (reason: string): Comparison["district"] => ({ refs: [], reason });

function compareDistrict(l: Listing, prices: DistrictPrices, perSqm: number | null): Comparison["district"] {
  if (l.propertyType !== "apartment") return none("Албан ёсны дундаж үнэ зөвхөн орон сууцанд гардаг.");
  if (l.currency !== "MNT") return none("Албан ёсны дундаж үнэ төгрөгөөр гардаг тул төгрөгийн үнэтэй зарыг л харьцуулна.");
  if (!l.price) return none("Үнээ оруулбал дүүргийн дундажтай харьцуулна.");
  if (!l.district) return none("Дүүргээ оруулбал дүүргийн дундажтай харьцуулна.");
  const name = coveredDistrict(l.district);
  if (!name) return none(`«${l.district}» албан ёсны үнийн мэдээнд ороогүй. Ойролцоох заруудтай харьцуулаарай.`);

  const rent = l.dealType === "rent";
  if (rent && !(l.rooms && l.rooms <= 3)) return none("Албан ёсны дундаж түрээс 1–3 өрөө байранд гардаг.");
  if (!rent && perSqm === null) return none("Талбайгаа (м²) оруулбал дүүргийн дундажтай харьцуулна.");

  const table = rent ? prices.rent : prices.sale;
  const row = table?.values[name];
  if (!table || !row) return none("Албан ёсны үнийн мэдээ одоогоор татагдсангүй. Дараа дахин үзээрэй.");
  const wanted: [string, string][] = rent
    ? [[["One-room", "Two-room", "Three-room"][l.rooms! - 1], `${l.rooms} өрөө`]]
    : [["Average price of new apartment", "Шинэ байр"], ["Average price of old apartment", "Хуучин байр"]];
  const mine = rent ? l.price : perSqm!;
  const refs = wanted.flatMap(([key, label]) => (row[key] ? [{ label, value: row[key], diffPct: diff(mine, row[key]) }] : []));
  if (refs.length === 0) return none("Албан ёсны үнийн мэдээ энэ сард гараагүй байна.");
  return { name, month: table.month, unit: rent ? "month" : "sqm", refs, reason: null };
}

export function compare(l: Listing, comparables: Comparable[], prices: DistrictPrices, now = Date.now()): Comparison {
  const perSqm = l.price && l.areaSqm ? l.price / l.areaSqm : null;
  const oldest = new Date(now - NEARBY_MAX_DAYS * 86_400_000).toISOString();
  const items = comparables
    .filter((c) => c.listingId === l.id && c.currency === l.currency && c.dealType === l.dealType)
    .map((c) => ({
      id: c.id, place: c.place, price: c.price, areaSqm: c.areaSqm, url: c.url, addedAt: c.addedAt,
      perSqm: c.price / c.areaSqm, counts: c.addedAt >= oldest, location: c.location ?? null,
    }))
    .sort((a, b) => a.perSqm - b.perSqm);
  const used = items.filter((i) => i.counts);
  const mid = used.length >= MIN_NEARBY ? median(used.map((i) => i.perSqm)) : null;
  return {
    listingId: l.id,
    currency: l.currency,
    rent: l.dealType === "rent",
    perSqm,
    price: l.price,
    location: l.location ?? null,
    mapStart: startPoint(l.district),
    district: compareDistrict(l, prices, perSqm),
    nearby: { items, median: mid, diffPct: mid && perSqm ? diff(perSqm, mid) : null, needed: Math.max(0, MIN_NEARBY - used.length) },
  };
}

export const hasResult = (c: Comparison) => c.district.refs.length > 0 || c.nearby.diffPct !== null;

// "Дунджаас 10% өндөр". Within 3% counts as the same: the averages are not more exact than that.
export function diffText(pct: number) {
  if (Math.abs(pct) <= 3) return "ойролцоо";
  return `${Math.abs(pct)}% ${pct > 0 ? "өндөр" : "бага"}`;
}
