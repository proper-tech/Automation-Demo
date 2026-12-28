// The monthly KPI score: five results, each measured against the agent's own target and capped at it.
// Worked out from what is in the app now, so deleting a sold listing also takes its deal out of the score.
import type { Client, Viewing } from "./crm";
import { query } from "./db";
import { commissionSum, soldListings } from "./insights";
import type { Listing } from "./listings";
import { localDay } from "./period";
import type { Share } from "./sharing";
import { KPI, type KpiKey, type Targets } from "./kpiParts";

const DEFAULT: Targets = { commission: 15_000_000, viewings: 15, deals: 3, listings: 6, shares: 60 };
const KEYS = KPI.map((k) => k.key);

export type KpiMonth = {
  month: string; // "YYYY-MM"
  score: number;
  parts: Record<KpiKey, { value: number; target: number; points: number }>;
  commissionUsd: number;
  posts: number;
  botClients: number;
  sources: { name: string; count: number }[];
};

export const monthsBack = (thisMonth: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const [y, m] = thisMonth.split("-").map(Number);
    return new Date(Date.UTC(y, m - n + i, 1)).toISOString().slice(0, 7);
  });

// Targets stay in force until the agent changes them. `custom` is false while the starting targets are used.
async function targetsFor(ownerId: string, months: string[]) {
  const rows = await query(`SELECT month, commission, deals, listings, viewings, shares FROM goals WHERE owner_id = $1 ORDER BY month`, [ownerId]);
  const read = (r: (typeof rows)[number]) =>
    Object.fromEntries(KEYS.map((k) => [k, r[k] === null ? DEFAULT[k] : Number(r[k])])) as Targets;
  return {
    custom: rows.length > 0,
    byMonth: Object.fromEntries(months.map((m) => {
      const row = rows.filter((r) => r.month <= m).at(-1) ?? rows[0];
      return [m, row ? read(row) : DEFAULT];
    })),
  };
}

export async function saveTargets(ownerId: string, month: string, input: Record<string, unknown>) {
  const t = {} as Targets;
  for (const k of KPI) {
    const n = Number(input?.[k.key]);
    if (!Number.isFinite(n) || n < 1 || n > k.most) return `${k.label}: 1-ээс дээш тоо оруулна уу`;
    t[k.key] = Math.round(n);
  }
  await query(
    `INSERT INTO goals (owner_id, month, commission, deals, listings, viewings, shares) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (owner_id, month) DO UPDATE SET commission = EXCLUDED.commission, deals = EXCLUDED.deals,
       listings = EXCLUDED.listings, viewings = EXCLUDED.viewings, shares = EXCLUDED.shares`,
    [ownerId, month, t.commission, t.deals, t.listings, t.viewings, t.shares],
  );
  return null;
}

export async function kpiMonths(
  ownerId: string, d: { listings: Listing[]; clients: Client[]; viewings: Viewing[]; shares: Share[] }, tz: number, count = 6,
) {
  const months = monthsBack(localDay(Date.now(), tz).slice(0, 7), count);
  const { byMonth, custom } = await targetsFor(ownerId, months);
  const monthOf = (at: string | null) => (at ? localDay(at, tz).slice(0, 7) : "");
  const sold = soldListings(d.listings);
  const now = Date.now();

  const rows = months.map((month): KpiMonth => {
    const deals = sold.filter((l) => monthOf(l.soldAt) === month);
    const money = commissionSum(deals);
    const clients = d.clients.filter((c) => monthOf(c.createdAt) === month);
    const value: Record<KpiKey, number> = {
      commission: money.mnt,
      viewings: d.viewings.filter((v) => v.status === "done" && new Date(v.at).getTime() <= now && monthOf(v.at) === month).length,
      deals: deals.length,
      listings: d.listings.filter((l) => monthOf(l.createdAt) === month).length,
      shares: d.shares.filter((s) => monthOf(s.sharedAt) === month).length,
    };
    const parts = Object.fromEntries(KPI.map((k) => {
      const target = byMonth[month][k.key];
      // Rounded down, so a part is full only when its target is really reached.
      return [k.key, { value: value[k.key], target, points: Math.floor(k.max * Math.min(1, value[k.key] / target)) }];
    })) as KpiMonth["parts"];
    const sources = new Map<string, number>();
    for (const c of clients) sources.set(c.source || "Тодорхойгүй", (sources.get(c.source || "Тодорхойгүй") ?? 0) + 1);
    return {
      month, parts,
      score: KEYS.reduce((s, k) => s + parts[k].points, 0),
      commissionUsd: money.usd,
      posts: d.listings.filter((l) => monthOf(l.postedAt) === month).length,
      botClients: clients.filter((c) => c.source === "Чатбот").length,
      sources: [...sources].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    };
  });
  return { months: rows, custom };
}
