// Shared by the full listing form and the short "Шинэ зар" window.
import type { Filled } from "@/lib/ai";
import type { Listing } from "@/lib/listings";
import { DEAL_LABEL, PROPERTY_LABEL } from "@/lib/postText";

export const DISTRICTS = ["Баянгол", "Баянзүрх", "Сонгинохайрхан", "Сүхбаатар", "Хан-Уул", "Чингэлтэй", "Налайх", "Багануур", "Багахангай"];

export const num = (v: string) => {
  const x = Number(v.replace(/[\s,']/g, ""));
  return v.trim() && Number.isFinite(x) ? x : null;
};

// "450000000" → "450 сая ₮", so a missing or extra zero is easy to spot.
export function priceInWords(v: string, currency: string) {
  const n = num(v);
  if (n === null || n === 0) return "";
  const sign = currency === "USD" ? "$" : "₮";
  const round = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (n >= 1e9) return `${round(n / 1e9)} тэрбум ${sign}`;
  if (n >= 1e6) return `${round(n / 1e6)} сая ${sign}`;
  if (n >= 1e3) return `${round(n / 1e3)} мянга ${sign}`;
  return `${n} ${sign}`;
}

export function autoTitle(f: { rooms: string; propertyType: Listing["propertyType"]; district: string }) {
  const rooms = num(f.rooms);
  const what = f.propertyType === "apartment" && rooms ? `${rooms} өрөө байр` : PROPERTY_LABEL[f.propertyType];
  return [f.district, what].filter(Boolean).join(", ");
}

// What the AI understood, in words, so the agent can check it at a glance.
export function filledWords(x: Filled) {
  return [
    x.dealType && DEAL_LABEL[x.dealType], x.propertyType && PROPERTY_LABEL[x.propertyType],
    x.price && priceInWords(String(x.price), x.currency ?? "MNT"), x.district, x.address, x.areaSqm && `${x.areaSqm} м²`, x.rooms && `${x.rooms} өрөө`,
    x.bathrooms && `${x.bathrooms} угаалгын өрөө`, x.floor && `${x.floor} давхар`, x.yearBuilt && `${x.yearBuilt} он`, ...(x.features ?? []),
  ].filter(Boolean).join(", ");
}
