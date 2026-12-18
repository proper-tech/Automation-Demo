import { CLIENT_STAGES, listClients, listViewings, matchListings } from "@/lib/crm";
import { getGoal, listTasks, viewStats } from "@/lib/insights";
import { listListings } from "@/lib/listings";
import { requireAgent } from "@/lib/session";

// GET → everything the overview page needs for the logged-in agent, in one call.
// ?tz=<minutes from getTimezoneOffset()> so "today" means the agent's own day.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;

  const tz = Number(new URL(req.url).searchParams.get("tz") ?? 0) || 0;
  const localNow = new Date(Date.now() - tz * 60_000);
  const dayStart = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()) + tz * 60_000;
  const dayEnd = dayStart + 86_400_000;
  const weekEnd = dayStart + 7 * 86_400_000;
  const monthKey = localNow.toISOString().slice(0, 7);
  const yearKey = localNow.toISOString().slice(0, 4);

  const [listings, clients, viewings, goal, tasks] = await Promise.all([
    listListings({ ownerId: agent.id }),
    listClients(agent.id),
    listViewings(agent.id),
    getGoal(agent.id),
    listTasks(agent.id),
  ]);
  const views = await viewStats(listings.map((l) => l.id));
  const byId = Object.fromEntries(listings.map((l) => [l.id, l]));
  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]));

  const commission = (l: (typeof listings)[number]) =>
    l.soldPrice !== null && l.commissionPct !== null ? (l.soldPrice * l.commissionPct) / 100 : 0;
  const sold = listings.filter((l) => l.status === "sold" && l.soldAt);
  const openClients = clients.filter((c) => c.stage !== "won" && c.stage !== "lost");
  const t = (iso: string) => new Date(iso).getTime();

  const viewingRow = (v: (typeof viewings)[number]) => ({
    ...v,
    listingTitle: byId[v.listingId]?.title ?? "Устгасан зар",
    clientName: clientById[v.clientId]?.name ?? "",
    clientPhone: clientById[v.clientId]?.phone ?? "",
  });

  // Month key (YYYY-MM) of a timestamp in the agent's time zone.
  const monthOf = (iso: string) => new Date(t(iso) - tz * 60_000).toISOString().slice(0, 7);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth() - 5 + i, 1));
    const key = d.toISOString().slice(0, 7);
    const deals = sold.filter((l) => monthOf(l.soldAt!) === key);
    return {
      key,
      month: d.getUTCMonth() + 1,
      commission: deals.reduce((s, l) => s + commission(l), 0),
      deals: deals.length,
      newClients: clients.filter((c) => monthOf(c.createdAt) === key).length,
      viewings: viewings.filter((v) => v.status === "done" && monthOf(v.at) === key).length,
    };
  });

  const won = clients.filter((c) => c.stage === "won").length;
  const lost = clients.filter((c) => c.stage === "lost").length;
  const sourceMap = new Map<string, { source: string; total: number; won: number }>();
  for (const c of clients) {
    const key = c.source || "Тодорхойгүй";
    const row = sourceMap.get(key) ?? { source: key, total: 0, won: 0 };
    row.total += 1;
    if (c.stage === "won") row.won += 1;
    sourceMap.set(key, row);
  }

  // How each listing on the market is doing, with a plain-language tip.
  const interested: Record<string, number> = {};
  for (const c of openClients) for (const l of matchListings(c, listings)) interested[l.id] = (interested[l.id] ?? 0) + 1;
  const health = listings
    .filter((l) => l.status === "ready" || l.status === "posted")
    .map((l) => {
      const since = l.postedAt ?? l.createdAt;
      const daysListed = Math.max(0, Math.floor((Date.now() - t(since)) / 86_400_000));
      const lv = viewings.filter((v) => v.listingId === l.id && v.status !== "cancelled");
      const v = views[l.id] ?? { total: 0, week: 0 };
      const tips: string[] = [];
      if (l.status === "ready") tips.push("Facebook-т хараахан нийтлээгүй");
      if (l.images.length < 3) tips.push("3-аас дээш зураг нэмбэл илүү их хандалт авна");
      if ((interested[l.id] ?? 0) > 0) tips.push(`${interested[l.id]} тохирох үйлчлүүлэгчид санал болгоорой`);
      if (daysListed >= 30 && lv.length === 0) tips.push("30+ хоног үзлэггүй: үнэ, зургаа эргэн харах");
      else if (daysListed >= 7 && v.week === 0) tips.push("Энэ 7 хоногт холбоосыг хэн ч нээгээгүй: дахин хуваалцаарай");
      return {
        id: l.id,
        title: l.title,
        image: l.images[0] ?? null,
        status: l.status,
        price: l.price,
        currency: l.currency,
        daysListed,
        views: v.total,
        viewsWeek: v.week,
        viewings: lv.length,
        interested: interested[l.id] ?? 0,
        tips,
        score: (daysListed >= 30 && lv.length === 0 ? 2 : 0) + (l.status === "ready" ? 1 : 0),
      };
    })
    .sort((a, b) => b.score - a.score || b.daysListed - a.daysListed);

  const soldDays = sold.map((l) => (t(l.soldAt!) - t(l.createdAt)) / 86_400_000);

  // Recent things that happened, newest first.
  type Ev = { at: string; kind: string; text: string; href: string };
  const events: Ev[] = [];
  for (const l of listings) {
    events.push({ at: l.createdAt, kind: "listing", text: `Шинэ зар: ${l.title}`, href: `/dashboard/listings/${l.id}` });
    if (l.postedAt) events.push({ at: l.postedAt, kind: "posted", text: `Facebook-т нийтэлсэн: ${l.title}`, href: `/dashboard/listings/${l.id}` });
    if (l.soldAt) events.push({ at: l.soldAt, kind: "sold", text: `Гэрээ хийсэн: ${l.title}`, href: `/dashboard/listings/${l.id}` });
  }
  for (const c of clients) {
    events.push({ at: c.createdAt, kind: "client", text: `Шинэ үйлчлүүлэгч: ${c.name}`, href: `/dashboard/clients/${c.id}` });
    for (const n of c.notes.slice(-3)) events.push({ at: n.at, kind: "note", text: `${c.name}: ${n.text}`, href: `/dashboard/clients/${c.id}` });
  }
  for (const v of viewings) {
    if (v.status === "done") {
      const who = clientById[v.clientId]?.name;
      events.push({ at: v.at, kind: "viewing", text: `Үзлэг болсон: ${byId[v.listingId]?.title ?? "зар"}${who ? ` (${who})` : ""}`, href: "/dashboard/viewings" });
    }
  }
  const activity = events
    .filter((e) => t(e.at) <= Date.now())
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);

  const openTasks = tasks.filter((x) => !x.done);

  return Response.json({
    agent: { name: agent.name },
    goal: { target: goal },
    months,
    funnel: CLIENT_STAGES.map((stage) => ({ stage, count: clients.filter((c) => c.stage === stage).length })),
    conversion: won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null,
    sources: [...sourceMap.values()].sort((a, b) => b.total - a.total),
    health,
    stats: {
      avgDaysToSell: soldDays.length ? Math.round(soldDays.reduce((s, d) => s + d, 0) / soldDays.length) : null,
      avgCommission: sold.length ? sold.reduce((s, l) => s + commission(l), 0) / sold.length : null,
      viewsWeek: Object.values(views).reduce((s, v) => s + v.week, 0),
      viewingsMonth: viewings.filter((v) => v.status === "done" && monthOf(v.at) === monthKey).length,
    },
    activity,
    tasks: openTasks.slice(0, 8),
    tasksOpen: openTasks.length,
    counts: {
      draft: listings.filter((l) => l.status === "draft").length,
      ready: listings.filter((l) => l.status === "ready").length,
      posted: listings.filter((l) => l.status === "posted").length,
      sold: sold.length,
      activeListings: listings.filter((l) => l.status === "ready" || l.status === "posted").length,
      openClients: openClients.length,
      newClientsWeek: clients.filter((c) => t(c.createdAt) >= dayStart - 6 * 86_400_000).length,
      viewingsWeek: viewings.filter((v) => v.status === "scheduled" && t(v.at) >= dayStart && t(v.at) < weekEnd).length,
    },
    money: {
      commissionMonth: sold.filter((l) => l.soldAt!.startsWith(monthKey)).reduce((s, l) => s + commission(l), 0),
      commissionYear: sold.filter((l) => l.soldAt!.startsWith(yearKey)).reduce((s, l) => s + commission(l), 0),
      dealsYear: sold.filter((l) => l.soldAt!.startsWith(yearKey)).length,
      pipelineValue: listings
        .filter((l) => (l.status === "ready" || l.status === "posted") && l.dealType === "sale")
        .reduce((s, l) => s + (l.price ?? 0), 0),
    },
    today: {
      viewings: viewings.filter((v) => v.status === "scheduled" && t(v.at) >= dayStart && t(v.at) < dayEnd).map(viewingRow),
      followUps: openClients
        .filter((c) => c.nextFollowUp && t(c.nextFollowUp) < dayEnd)
        .sort((a, b) => a.nextFollowUp!.localeCompare(b.nextFollowUp!))
        .map((c) => ({ id: c.id, name: c.name, phone: c.phone, stage: c.stage, nextFollowUp: c.nextFollowUp, overdue: t(c.nextFollowUp!) < dayStart })),
      drafts: listings.filter((l) => l.status === "draft").slice(0, 5).map((l) => ({ id: l.id, title: l.title })),
    },
    upcoming: viewings
      .filter((v) => v.status === "scheduled" && t(v.at) >= dayEnd && t(v.at) < weekEnd)
      .map(viewingRow),
    recentListings: listings.slice(0, 4),
  });
}
