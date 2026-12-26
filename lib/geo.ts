// Points on the map for listings and nearby listings. Agents set them by tapping the map.
import { coveredDistrict } from "./districtPrices";

export type Point = { lat: number; lng: number };

// A point in Mongolia, or null for anything else.
export function pointOrNull(v: unknown): Point | null {
  if (!v || typeof v !== "object") return null;
  const { lat, lng } = v as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!(lat >= 41 && lat <= 53 && lng >= 87 && lng <= 120)) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

// Roughly where each district's built-up area is: only decides what the map shows before a point is set.
const CENTRES: Record<string, Point> = {
  "Баянгол": { lat: 47.912, lng: 106.87 },
  "Баянзүрх": { lat: 47.918, lng: 106.96 },
  "Сонгинохайрхан": { lat: 47.92, lng: 106.81 },
  "Сүхбаатар": { lat: 47.922, lng: 106.92 },
  "Хан-Уул": { lat: 47.888, lng: 106.905 },
  "Чингэлтэй": { lat: 47.93, lng: 106.905 },
  "Налайх": { lat: 47.774, lng: 107.254 },
  "Багануур": { lat: 47.79, lng: 108.36 },
  "Багахангай": { lat: 47.36, lng: 107.48 },
};
export const OUTER: [string, RegExp][] = [["Налайх", /налайх|nalaikh/i], ["Багануур", /багануур|baganuur/i], ["Багахангай", /багахангай|bagakhangai/i]];

export function startPoint(district: string): Point {
  const name = coveredDistrict(district) ?? OUTER.find(([, re]) => re.test(district))?.[0];
  return CENTRES[name ?? "Сүхбаатар"];
}
