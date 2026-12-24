// Official average apartment prices and rents by district, published monthly by the
// National Statistics Office of Mongolia (data.1212.mn, open data: name the source when showing it).
// The last copy we read is kept in the database, so the site being down never empties the page.
import { query } from "./db";

const BASE = "https://data.1212.mn/api/v1/en/NSO/Economy, environment/Housing price index/";
const SALE_TABLE = "DT_NSO_0300_00V4.px"; // million ₮ per m², new and old apartments
const RENT_TABLE = "DT_NSO_0300_00V5.px"; // million ₮ per month, 1 to 3 rooms
const REFRESH_MS = 24 * 3_600_000;
const RETRY_MS = 3_600_000; // after a failed read
const TIMEOUT_MS = 8_000;

// Mongolian name, the name in the tables, and how agents may write it (the field is free text).
const DISTRICTS = [
  { name: "Баянгол", en: "Bayangol", match: /баянгол|bayangol|(^|[^\p{L}])бгд($|[^\p{L}])/u },
  { name: "Баянзүрх", en: "Bayanzurkh", match: /баянз[үу]рх|bayanzurkh|(^|[^\p{L}])бзд($|[^\p{L}])/u },
  { name: "Сонгинохайрхан", en: "Songinokhairkhan", match: /сонгино\s?хайрхан|songinokhairkhan|(^|[^\p{L}])схд($|[^\p{L}])/u },
  { name: "Сүхбаатар", en: "Sukhbaatar", match: /с[үу]хбаатар|sukhbaatar|(^|[^\p{L}])сбд($|[^\p{L}])/u },
  { name: "Хан-Уул", en: "Khan-Uul", match: /хан[\s-]?уул|khan[\s-]?uul|(^|[^\p{L}])худ($|[^\p{L}])/u },
  { name: "Чингэлтэй", en: "Chingeltei", match: /чингэлтэй|chingeltei|(^|[^\p{L}])чд($|[^\p{L}])/u },
];

export const coveredDistrict = (text: string) => DISTRICTS.find((d) => d.match.test(text.toLowerCase()))?.name ?? null;

// ₮ by district, then by the table's own first column ("Average price of new apartment", "One-room", ...).
type Table = { month: string; values: Record<string, Record<string, number>> };
export type DistrictPrices = { sale: Table | null; rent: Table | null };
type Stored = DistrictPrices & { checkedAt: string; failed: boolean };

type Meta = { variables: { code: string; text: string; values: string[]; valueTexts: string[] }[] };
type Answer = { columns: { code: string; type: string }[]; data: { key: string[]; values: string[] }[] };

async function call<T>(table: string, body?: unknown): Promise<T> {
  const r = await fetch(encodeURI(BASE + table), {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`${table}: HTTP ${r.status}`);
  return JSON.parse((await r.text()).replace(/^\uFEFF/, "")) as T;
}

async function readTable(table: string): Promise<Table> {
  const { variables } = await call<Meta>(table);
  const find = (text: string) => {
    const v = variables.find((x) => x.text === text);
    if (!v) throw new Error(`${table}: no "${text}" column`);
    return v;
  };
  const [kind, district, month] = [find("Indicator"), find("District"), find("Month")];
  // Month names are "2026-11", now and then with a typo such as "22026-08": the last seven characters are right.
  const months = month.values
    .map((code, i) => ({ code, label: month.valueTexts[i].slice(-7) }))
    .filter((m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m.label))
    .sort((a, b) => b.label.localeCompare(a.label))
    .slice(0, 3);

  const answer = await call<Answer>(table, {
    query: [kind, district, month].map((v) => ({
      code: v.code,
      selection: { filter: "item", values: v === month ? months.map((m) => m.code) : v.values },
    })),
    response: { format: "json" },
  });
  const at = (v: { code: string }) => answer.columns.filter((c) => c.type !== "c").findIndex((c) => c.code === v.code);
  const [k, d, m] = [at(kind), at(district), at(month)];

  // The newest month that has figures.
  for (const { code, label } of months) {
    const values: Table["values"] = {};
    for (const row of answer.data) {
      if (row.key[m] !== code) continue;
      const name = DISTRICTS.find((x) => x.en === district.valueTexts[district.values.indexOf(row.key[d])])?.name;
      const millions = Number(row.values[0]);
      if (!name || !(millions > 0)) continue;
      // Both tables are in millions. Anything else means the table changed, and a wrong price is worse than none.
      if (millions > 100) throw new Error(`${table}: unexpected value ${row.values[0]}`);
      (values[name] ??= {})[kind.valueTexts[kind.values.indexOf(row.key[k])]] = Math.round(millions * 1_000_000);
    }
    if (Object.keys(values).length > 0) return { month: label, values };
  }
  throw new Error(`${table}: no figures`);
}

let running: Promise<DistrictPrices> | null = null;

async function refresh(old: Stored | null): Promise<DistrictPrices> {
  const [sale, rent] = await Promise.allSettled([readTable(SALE_TABLE), readTable(RENT_TABLE)]);
  for (const r of [sale, rent]) if (r.status === "rejected") console.warn("[prices] could not read data.1212.mn:", r.reason?.message ?? r.reason);
  const next: Stored = {
    sale: sale.status === "fulfilled" ? sale.value : old?.sale ?? null,
    rent: rent.status === "fulfilled" ? rent.value : old?.rent ?? null,
    failed: sale.status === "rejected" || rent.status === "rejected",
    checkedAt: new Date().toISOString(),
  };
  await query(
    `INSERT INTO district_prices (id, data) VALUES (1, $1::text::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [JSON.stringify(next)],
  );
  return next;
}

export async function districtPrices(): Promise<DistrictPrices> {
  const rows = await query(`SELECT data::text AS data FROM district_prices WHERE id = 1`);
  const stored: Stored | null = rows[0] ? JSON.parse(rows[0].data) : null;
  if (stored && Date.now() - new Date(stored.checkedAt).getTime() < (stored.failed ? RETRY_MS : REFRESH_MS)) return stored;
  running ??= refresh(stored).finally(() => { running = null; });
  return running;
}
