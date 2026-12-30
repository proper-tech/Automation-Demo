// The five parts of the KPI score and their weights (100 together). Client-safe.
// The weights are provisional and only coach the agent: nothing is paid by them.
export const KPI = [
  { key: "commission", label: "Шимтгэл", unit: "", max: 35, most: 1e12 },
  { key: "viewings", label: "Үзлэг", unit: "үзлэг", max: 20, most: 1000 },
  { key: "deals", label: "Гэрээ", unit: "гэрээ", max: 15, most: 1000 },
  { key: "listings", label: "Шинэ зар", unit: "зар", max: 15, most: 1000 },
  { key: "shares", label: "Групп пост", unit: "пост", max: 15, most: 1000 },
] as const;

export type KpiKey = (typeof KPI)[number]["key"];
export type Targets = Record<KpiKey, number>;

// Used until an agent sets their own, and for everyone alike on the broker's page.
export const DEFAULT_TARGETS: Targets = { commission: 15_000_000, viewings: 15, deals: 3, listings: 6, shares: 60 };

// Rounded down, so a part is full only when its target is really reached.
export const pointsFor = (max: number, value: number, target: number) => Math.floor(max * Math.min(1, value / target));
