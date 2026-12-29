// Which homes suit which people. One set of rules for the chatbot, the client page and the listing page.
import type { Client } from "./crm";
import { coveredDistrict } from "./districtPrices";
import { moneyShort } from "./format";
import { OUTER, type Point } from "./geo";
import type { Listing, PropertyType } from "./listings";

export const DISTRICTS = ["Баянгол", "Баянзүрх", "Сонгинохайрхан", "Сүхбаатар", "Хан-Уул", "Чингэлтэй", "Налайх", "Багануур", "Багахангай"];

export type Wish = {
  dealType: "" | "sale" | "rent";
  propertyType: "" | PropertyType;
  minPrice: number; // ₮, 0 = not said; the same for the numbers below
  maxPrice: number;
  districts: string[];
  centre: boolean;
  place: string; // a smaller place than a district: "Зайсан", "120 мянгат"
  minRooms: number;
  maxRooms: number;
  minArea: number;
  maxArea: number;
};

// Too little to choose by: better to ask than to send five random homes.
export const isVague = (w: Wish) =>
  !w.minPrice && !w.maxPrice && !w.minRooms && !w.maxRooms && !w.minArea && !w.maxArea && !w.centre && !w.place && !w.districts.length;

const SQUARE: Point = { lat: 47.9189, lng: 106.9176 }; // Sükhbaatar Square
const CENTRE_KM = 2.5;
const CENTRE_DISTRICTS = ["Сүхбаатар", "Чингэлтэй"]; // for listings without a point on the map

function kmFromSquare(p: Point) {
  const rad = Math.PI / 180;
  const x = (p.lng - SQUARE.lng) * rad * Math.cos(SQUARE.lat * rad);
  return Math.hypot(x, (p.lat - SQUARE.lat) * rad) * 6371;
}
const districtOf = (l: Listing) =>
  coveredDistrict(l.district) ?? OUTER.find(([, re]) => re.test(l.district))?.[0] ?? coveredDistrict(l.address);

// How far a listing is from the wish: 0 = everything fits. Null = pointless to offer: no price in tögrög to
// hold against the budget, or more than twice what the person can pay.
// "notes" says in words what does not fit, so the customer is never misled.
export function compare(l: Listing, w: Wish): { miss: number; notes: string[] } | null {
  let miss = 0;
  const notes: string[] = [];

  if (w.minPrice || w.maxPrice) {
    // Without a price in tögrög we can't say that it fits the budget.
    if (l.price === null || l.currency !== "MNT") return null;
    const over = w.maxPrice ? l.price - w.maxPrice : 0;
    const under = w.minPrice ? w.minPrice - l.price : 0;
    if (over > w.maxPrice) return null;
    if (over > 0) {
      miss += 0.5 + (over / w.maxPrice) * 2;
      notes.push(`Төсвөөс ${moneyShort(over)} илүү`);
    } else if (under > 0) {
      miss += 0.25 + under / w.minPrice;
      notes.push(`Төсвөөс ${moneyShort(under)} хямд`);
    }
  }

  const rooms = l.rooms;
  if (w.minRooms || w.maxRooms) {
    if (rooms === null) {
      miss += 0.5;
      notes.push("Өрөөний тоо бичээгүй");
    } else {
      const off = w.minRooms && rooms < w.minRooms ? w.minRooms - rooms : w.maxRooms && rooms > w.maxRooms ? rooms - w.maxRooms : 0;
      if (off) {
        miss += 0.8 * off;
        notes.push(`${rooms} өрөө`);
      }
    }
  }

  if (w.minArea || w.maxArea) {
    const area = l.areaSqm;
    if (area === null) {
      miss += 0.5;
      notes.push("Талбай бичээгүй");
    } else if ((w.minArea && area < w.minArea) || (w.maxArea && area > w.maxArea)) {
      miss += 0.4 + (area < w.minArea ? w.minArea / area - 1 : area / w.maxArea - 1);
      notes.push(`${area} м²`);
    }
  }

  if (w.districts.length || w.centre || w.place) {
    const district = districtOf(l) ?? "";
    const words = `${l.title} ${l.district} ${l.address}`.toLowerCase();
    const fits =
      (w.place && words.includes(w.place.toLowerCase())) ||
      (!w.place && w.districts.includes(district)) ||
      (w.centre && (l.location ? kmFromSquare(l.location) <= CENTRE_KM : CENTRE_DISTRICTS.includes(district)));
    if (!fits) {
      // The right district but another part of it is closer than another district.
      miss += w.districts.includes(district) ? 0.7 : 1.5;
      notes.push("Өөр байршил");
    }
  }
  return { miss, notes };
}

// ---- Clients -----------------------------------------------------------------------

const districtIn = (text: string) => coveredDistrict(text) ?? OUTER.find(([, re]) => re.test(text))?.[0] ?? null;

// The district field of a client is free text: "Хан-Уул, Зайсан" or "Хотын төв".
export function wishOf(c: Client): Wish {
  const parts = c.district.split(/[,;/]|\s(?:эсвэл|болон)\s/).map((p) => p.trim()).filter(Boolean);
  const isCentre = (p: string) => /хотын төв|төвд|^төв$/i.test(p);
  return {
    dealType: c.need === "rent" ? "rent" : "sale",
    propertyType: c.propertyType,
    minPrice: 0,
    maxPrice: c.budget ?? 0,
    districts: parts.flatMap((p) => districtIn(p) ?? []),
    centre: parts.some(isCentre),
    place: parts.find((p) => !districtIn(p) && !isCentre(p)) ?? "",
    minRooms: c.rooms ?? 0,
    maxRooms: c.rooms ?? 0,
    minArea: 0,
    maxArea: 0,
  };
}
// The other way round, for the district field.
export const areaText = (w: Wish) => [...w.districts, w.place, w.centre && "Хотын төв"].filter(Boolean).join(", ");

const looking = (c: Client) => c.need === "buy" || c.need === "rent";
export const onMarket = (l: Listing) => l.status === "ready" || l.status === "posted";

function fit(l: Listing, c: Client, w: Wish, most: number) {
  if (l.dealType !== w.dealType || (w.propertyType && l.propertyType !== w.propertyType)) return null;
  const r = compare(l, w);
  return r && r.miss <= most ? r : null;
}

// Listings of this agent that fit what the client is looking for, best first.
export function matchListings(c: Client, listings: Listing[]) {
  if (!looking(c)) return [];
  const w = wishOf(c);
  return listings.filter(onMarket)
    .flatMap((l) => {
      const r = fit(l, c, w, 2);
      return r ? [{ l, miss: r.miss }] : [];
    })
    .sort((a, b) => a.miss - b.miss)
    .slice(0, 6)
    .map((x) => x.l);
}

export type ClientMatch = { client: Client; notes: string[] };

// Clients to tell about a listing, best first. Only people who said what they want, and for whom it is not
// far off: this list is for calling, so a wrong name in it costs the agent more than a missing one.
export function matchClients(l: Listing, clients: Client[]): ClientMatch[] {
  if (!onMarket(l)) return [];
  return clients
    .flatMap((client) => {
      if (!looking(client) || client.stage === "won" || client.stage === "lost") return [];
      const w = wishOf(client);
      if (isVague(w)) return [];
      // Someone with 800 million is not looking for a home of 200.
      if (w.maxPrice && l.price !== null && l.price < w.maxPrice / 2) return [];
      const r = fit(l, client, w, 1);
      return r ? [{ client, ...r }] : [];
    })
    .sort((a, b) => a.miss - b.miss)
    .slice(0, 20)
    .map(({ client, notes }) => ({ client, notes }));
}

// ---- The message to a client ----------------------------------------------------------

const unnamed = (name: string) => /^Messenger хэрэглэгч/.test(name);

const factsLine = (l: Listing) => [
  l.price !== null && `${moneyShort(l.price, l.currency)}${l.dealType === "rent" ? " сард" : ""}`,
  l.rooms !== null && `${l.rooms} өрөө`,
  l.areaSqm !== null && `${l.areaSqm} м²`,
  l.district,
].filter(Boolean).join(", ");

// What the client asked for, in words. Empty when nothing is known.
export const needText = (c: Client) =>
  [c.district, c.rooms !== null && `${c.rooms} өрөө`, c.budget !== null && `${moneyShort(c.budget)} хүртэл`].filter(Boolean).join(", ");

// Greeting, link and signature are always written here, so the AI can't get them wrong.
export function clientMessage(l: Listing, c: Client, url: string, agentName: string, body?: string) {
  const hello = unnamed(c.name) ? "Сайн байна уу." : `Сайн байна уу, ${c.name}.`;
  const main = body || `Таны хайж байсантай төстэй байр гарлаа.\n\n${l.title}\n${factsLine(l)}`;
  return `${hello} ${main}\n\nЗураг, дэлгэрэнгүй:\n${url}\n\nҮзэх бол надад хэлээрэй. ${agentName}`;
}
