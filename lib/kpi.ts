// The monthly KPI score: five results, each measured against the agent's own target and capped at it.
// Worked out from what is in the app now, so deleting a sold listing also takes its deal out of the score.
import type { Client, Viewing } from "./crm";
import { query } from "./db";
import { commissionSum, soldListings } from "./insights";
import type { Listing } from "./listings";
import { localDay } from "./period";
import type { Share } from "./sharing";
import { DEFAULT_TARGETS as DEFAULT, KPI, pointsFor, type KpiKey, type Targets } from "./kpiParts";

const KEYS = KPI.map((k) => k.key);

// One thing that counted towards a part, oldest first: a deal, a viewing, a listing or a group post.
export type Earned = { title: string; note: string; at: string; size: number; href: string };

export type KpiMonth = {
  month: string; // "YYYY-MM"
  score: number;
  parts: Record<KpiKey, { value: number; target: number; points: number }>;
  earned: Record<KpiKey, Earned[]>;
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
  const listing = new Map(d.listings.map((l) => [l.id, l]));
  const client = new Map(d.clients.map((c) => [c.id, c]));
  const place = (id: string) => listing.get(id)?.title || "";
  const page = (id: string) => (listing.has(id) ? `/dashboard/listings/${id}` : "");
  const byDate = (list: Earned[]) => list.sort((a, b) => a.at.localeCompare(b.at));

  const rows = months.map((month): KpiMonth => {
    const deals = sold.filter((l) => monthOf(l.soldAt) === month);
    const money = commissionSum(deals);
    const clients = d.clients.filter((c) => monthOf(c.createdAt) === month);
    const sale = (l: Listing, size: number): Earned => ({ title: l.title || "Гарчиггүй зар", note: "", at: l.soldAt!, size, href: page(l.id) });
    const earned: Record<KpiKey, Earned[]> = {
      commission: byDate(deals.map((l) => sale(l, commissionSum([l]).mnt)).filter((e) => e.size > 0)),
      viewings: byDate(d.viewings.filter((v) => v.status === "done" && new Date(v.at).getTime() <= now && monthOf(v.at) === month)
        .map((v) => ({ title: client.get(v.clientId)?.name || "Үзлэг", note: place(v.listingId), at: v.at, size: 1, href: client.has(v.clientId) ? `/dashboard/clients/${v.clientId}` : page(v.listingId) }))),
      deals: byDate(deals.map((l) => sale(l, 1))),
      listings: byDate(d.listings.filter((l) => monthOf(l.createdAt) === month)
        .map((l) => ({ title: l.title || "Гарчиггүй зар", note: "", at: l.createdAt, size: 1, href: page(l.id) }))),
      shares: byDate(d.shares.filter((s) => monthOf(s.sharedAt) === month)
        .map((s) => ({ title: s.groupName, note: place(s.listingId), at: s.sharedAt, size: 1, href: s.postUrl || page(s.listingId) }))),
    };
    const value: Record<KpiKey, number> = {
      commission: money.mnt,
      viewings: earned.viewings.length,
      deals: deals.length,
      listings: earned.listings.length,
      shares: earned.shares.length,
    };
    const parts = Object.fromEntries(KPI.map((k) => {
      const target = byMonth[month][k.key];
      return [k.key, { value: value[k.key], target, points: pointsFor(k.max, value[k.key], target) }];
    })) as KpiMonth["parts"];
    const sources = new Map<string, number>();
    for (const c of clients) sources.set(c.source || "Тодорхойгүй", (sources.get(c.source || "Тодорхойгүй") ?? 0) + 1);
    return {
      month, parts, earned,
      score: KEYS.reduce((s, k) => s + parts[k].points, 0),
      commissionUsd: money.usd,
      posts: d.listings.filter((l) => monthOf(l.postedAt) === month).length,
      botClients: clients.filter((c) => c.source === "Чатбот").length,
      sources: [...sources].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    };
  });
  return { months: rows, custom };
}
