// Numbers behind the goal, activity, listing progress and statistics pages.
// Everything is worked out from what agents already enter, so past data counts too.
import type { Client, Viewing } from "./crm";
import type { Opens } from "./linkOpens";
import type { Listing } from "./listings";
import { daysBetween, localDay, quarterOf } from "./period";
import type { Group, Share } from "./sharing";
import type { Task } from "./tasks";

// ---- Money ---------------------------------------------------------------------

export type Money = { mnt: number; usd: number };

export const soldListings = (listings: Listing[]) => listings.filter((l) => l.status === "sold" && l.soldAt);

// Dollar deals are kept apart: there is no exchange rate in the app to add them to tögrög.
export function commissionSum(sold: Listing[]): Money {
  const out: Money = { mnt: 0, usd: 0 };
  for (const l of sold) {
    if (l.soldPrice === null || l.commissionPct === null) continue;
    out[l.currency === "USD" ? "usd" : "mnt"] += (l.soldPrice * l.commissionPct) / 100;
  }
  return out;
}

// ---- Recent activity -------------------------------------------------------------

export type ActivityKind = "listing" | "facebook" | "deal" | "client" | "viewing" | "task";
export type ActivityItem = { at: string; kind: ActivityKind; text: string; detail: string; href: string };

export function activityFeed(d: { listings: Listing[]; clients: Client[]; viewings: Viewing[]; shares: Share[]; tasks: Task[] }, limit = 200) {
  const title = Object.fromEntries(d.listings.map((l) => [l.id, l.title]));
  const clientName = Object.fromEntries(d.clients.map((c) => [c.id, c.name]));
  const listingName = (id: string) => title[id] ?? "Устгасан зар";
  const out: ActivityItem[] = [];
  const add = (at: string | null, kind: ActivityKind, text: string, detail: string, href: string) => {
    if (at) out.push({ at, kind, text, detail, href });
  };

  for (const l of d.listings) {
    const href = `/dashboard/listings/${l.id}`;
    add(l.createdAt, "listing", "Шинэ зар оруулсан", l.title, href);
    add(l.postedAt, "facebook", "Facebook-т нийтэлсэн", l.title, href);
    if (l.status === "sold") add(l.soldAt, "deal", l.dealType === "rent" ? "Түрээслүүлсэн" : "Зарсан", l.title, href);
  }
  for (const s of d.shares) add(s.sharedAt, "facebook", `«${s.groupName}» группт хуваалцсан`, listingName(s.listingId), s.postUrl || `/dashboard/listings/${s.listingId}/share`);
  for (const c of d.clients) {
    const href = `/dashboard/clients/${c.id}`;
    add(c.createdAt, "client", "Шинэ үйлчлүүлэгч", c.name, href);
    // The note typed while adding the client carries the same time: that is one event, not two.
    for (const n of c.notes) if (n.at !== c.createdAt) add(n.at, "client", `Тэмдэглэл: ${c.name}`, n.text, href);
  }
  for (const v of d.viewings) {
    const who = clientName[v.clientId];
    const detail = who ? `${listingName(v.listingId)} · ${who}` : listingName(v.listingId);
    add(v.createdAt, "viewing", "Үзлэг товлосон", detail, "/dashboard/viewings");
    if (v.status === "done") add(v.at, "viewing", "Үзлэг болсон", detail, "/dashboard/viewings");
  }
  for (const t of d.tasks) add(t.doneAt, "task", "Ажил дууссан", t.text, "/dashboard/tasks");

  const now = new Date().toISOString();
  return out.filter((e) => e.at <= now).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// ---- Listing progress --------------------------------------------------------------

export type Tip = { text: string; action: string; href: string };
export type ListingHealth = {
  id: string; title: string; image: string | null; status: Listing["status"]; price: number | null; currency: string;
  days: number; opens: number; opensWeek: number; viewingsDone: number; viewingsPlanned: number; tips: Tip[];
};

const MIN_PHOTOS = 5;
const MIN_DESCRIPTION = 80;
const LONG_ON_MARKET_DAYS = 60;

export function listingHealth(
  d: { listings: Listing[]; viewings: Viewing[]; shares: Share[]; groups: Group[]; opens: Record<string, Opens>; countingSince: string | null },
  tz: number,
): ListingHealth[] {
  const now = Date.now();
  const today = localDay(now, tz);
  const weekAgo = new Date(now - 7 * 86_400_000).toISOString();

  return d.listings
    .filter((l) => l.status === "ready" || l.status === "posted")
    .map((l) => {
      const since = l.status === "posted" && l.postedAt ? l.postedAt : l.createdAt;
      const days = Math.max(0, daysBetween(localDay(since, tz), today));
      const mine = d.viewings.filter((v) => v.listingId === l.id);
      const done = mine.filter((v) => v.status === "done").length;
      const planned = mine.filter((v) => v.status === "scheduled" && new Date(v.at).getTime() >= now).length;
      const missed = mine.some((v) => v.status === "scheduled" && localDay(v.at, tz) < today);
      const opens = d.opens[l.id] ?? { total: 0, week: 0 };
      const edit = `/dashboard/listings/${l.id}`;
      const share = `/dashboard/listings/${l.id}/share`;

      // Most useful first; the page shows two at most.
      const tips: Tip[] = [];
      if (missed) tips.push({ text: "Өнгөрсөн үзлэг болсон эсэхийг тэмдэглээгүй байна.", action: "Үзлэгүүд", href: "/dashboard/viewings" });
      if (l.price === null) tips.push({ text: "Үнэ бичээгүй байна. Үнэтэй зарыг хүн илүү сонирхдог.", action: "Үнэ нэмэх", href: edit });
      if (l.images.length < MIN_PHOTOS) {
        tips.push({
          text: l.images.length === 0 ? "Зураггүй байна. Хамгийн түрүүнд зураг нэмээрэй." : `${l.images.length} зурагтай байна. ${MIN_PHOTOS}-аас дээш болгоорой.`,
          action: "Зураг нэмэх", href: edit,
        });
      }
      if (done >= 3 && planned === 0) tips.push({ text: `${done} үзлэг болсон ч гэрээ болоогүй. Үнийг эзэнтэй нь ярилцаарай.`, action: "Зараа засах", href: edit });
      else if (opens.total >= 20 && done + planned === 0) tips.push({ text: `Холбоосыг ${opens.total} удаа нээсэн ч үзлэг алга. Үнэ, зургаа шалгаарай.`, action: "Зараа засах", href: edit });
      if (d.groups.length > 0 && days >= 1 && !d.shares.some((s) => s.listingId === l.id && s.sharedAt >= weekAgo)) {
        tips.push({ text: "Сүүлийн 7 хоногт группт хуваалцаагүй байна.", action: "Хуваалцах", href: share });
      } else if (days >= 7 && opens.week === 0 && d.countingSince && d.countingSince < weekAgo) {
        tips.push({ text: "Энэ 7 хоногт холбоосыг хэн ч нээгээгүй. Дахин хуваалцаарай.", action: "Хуваалцах", href: share });
      }
      if (days >= LONG_ON_MARKET_DAYS) tips.push({ text: `${days} хоног болжээ. Үнэ эсвэл нүүр зургаа шинэчлээрэй.`, action: "Зараа засах", href: edit });
      if (l.description.length < MIN_DESCRIPTION) tips.push({ text: "Тайлбар богино байна. Давуу талыг нь бичээрэй.", action: "Тайлбар нэмэх", href: edit });

      return {
        id: l.id, title: l.title, image: l.images[0] ?? null, status: l.status, price: l.price, currency: l.currency,
        days, opens: opens.total, opensWeek: opens.week, viewingsDone: done, viewingsPlanned: planned, tips: tips.slice(0, 2),
      };
    })
    .sort((a, b) => b.tips.length - a.tips.length || b.days - a.days);
}

// ---- Statistics --------------------------------------------------------------------

export type QuarterRow = { q: number; future: boolean; current: boolean; commission: number; commissionUsd: number; deals: number; listings: number; clients: number; viewings: number };
export type YearRow = { year: number; quarters: QuarterRow[] };

const average = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export function statistics(d: { listings: Listing[]; clients: Client[]; viewings: Viewing[]; opens: Record<string, Opens> }, tz: number) {
  const today = localDay(Date.now(), tz);
  const thisYear = Number(today.slice(0, 4));
  const sold = soldListings(d.listings);
  const done = d.viewings.filter((v) => v.status === "done");
  const inQuarter = (iso: string, year: number, q: number) => {
    const day = localDay(iso, tz);
    return Number(day.slice(0, 4)) === year && quarterOf(day) === q;
  };

  const firstYear = [...d.listings.map((l) => l.createdAt), ...d.clients.map((c) => c.createdAt), ...done.map((v) => v.at)]
    .reduce((min, iso) => Math.min(min, Number(localDay(iso, tz).slice(0, 4))), thisYear);
  const years: YearRow[] = [];
  for (let year = thisYear; year >= firstYear; year--) {
    years.push({
      year,
      quarters: [1, 2, 3, 4].map((q) => {
        const deals = sold.filter((l) => inQuarter(l.soldAt!, year, q));
        const money = commissionSum(deals);
        return {
          q,
          current: year === thisYear && q === quarterOf(today),
          future: year === thisYear && q > quarterOf(today),
          commission: money.mnt,
          commissionUsd: money.usd,
          deals: deals.length,
          listings: d.listings.filter((l) => inQuarter(l.createdAt, year, q)).length,
          clients: d.clients.filter((c) => inQuarter(c.createdAt, year, q)).length,
          viewings: done.filter((v) => inQuarter(v.at, year, q)).length,
        };
      }),
    });
  }

  const paid = sold.filter((l) => l.currency !== "USD" && l.soldPrice !== null && l.commissionPct !== null);
  const won = d.clients.filter((c) => c.stage === "won").length;
  const lost = d.clients.filter((c) => c.stage === "lost").length;
  const soldIds = new Set(sold.map((l) => l.id));
  const sources = new Map<string, number>();
  for (const c of d.clients) sources.set(c.source || "Тодорхойгүй", (sources.get(c.source || "Тодорхойгүй") ?? 0) + 1);

  return {
    years,
    extra: {
      daysToSell: average(sold.map((l) => Math.max(0, daysBetween(localDay(l.createdAt, tz), localDay(l.soldAt!, tz))))),
      commissionPerDeal: average(paid.map((l) => commissionSum([l]).mnt)),
      viewingsPerDeal: sold.length ? done.filter((v) => soldIds.has(v.listingId)).length / sold.length : null,
      winRate: won + lost ? Math.round((won / (won + lost)) * 100) : null,
      won,
      decided: won + lost,
      deals: sold.length,
      opensTotal: Object.values(d.opens).reduce((s, o) => s + o.total, 0),
      opensWeek: Object.values(d.opens).reduce((s, o) => s + o.week, 0),
    },
    sources: [...sources].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
  };
}
