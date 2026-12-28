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
