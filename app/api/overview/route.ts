import { countStuck } from "@/lib/autopostQueue";
import { answersSince, listChats } from "@/lib/chats";
import { listClients, listViewings } from "@/lib/crm";
import { commissionSum, soldListings } from "@/lib/insights";
import { kpiMonths } from "@/lib/kpi";
import { listPages } from "@/lib/fbPages";
import { listListings } from "@/lib/listings";
import { dayStartOf, localDay, tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";
import { dailyTask, listGroups, listShares } from "@/lib/sharing";

// GET → everything the overview page needs for the logged-in agent, in one call.
// ?tz=<minutes from getTimezoneOffset()> so "today" means the agent's own day.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;

  const tz = tzOf(req);
  const localNow = new Date(Date.now() - tz * 60_000);
  const dayStart = dayStartOf(tz);
  const dayEnd = dayStart + 86_400_000;
  const weekEnd = dayStart + 7 * 86_400_000;
  const monthKey = localNow.toISOString().slice(0, 7);
  const yearKey = localNow.toISOString().slice(0, 4);

  const [listings, clients, viewings, groups, shares, answers, chats, pages, stuckPosts] = await Promise.all([
    listListings({ ownerId: agent.id }),
    listClients(agent.id),
    listViewings(agent.id),
    listGroups(agent.id),
    listShares(agent.id),
    answersSince(agent.id, dayStart),
    listChats(agent.id),
    listPages(agent.id),
    countStuck(agent.id),
  ]);
  const { months } = await kpiMonths(agent.id, { listings, clients, viewings, shares }, tz, 1);
  const byId = Object.fromEntries(listings.map((l) => [l.id, l]));
  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]));

  const sold = soldListings(listings);
  const soldIn = (period: string) => sold.filter((l) => localDay(l.soldAt!, tz).startsWith(period));
  const month = commissionSum(soldIn(monthKey));
  const openClients = clients.filter((c) => c.stage !== "won" && c.stage !== "lost");
  const t = (iso: string) => new Date(iso).getTime();

  const viewingRow = (v: (typeof viewings)[number]) => ({
    ...v,
    listingTitle: byId[v.listingId]?.title ?? "Устгасан зар",
    listingImage: byId[v.listingId]?.images[0] ?? null,
    listingPlace: [byId[v.listingId]?.district, byId[v.listingId]?.address].filter(Boolean).join(", "),
    clientName: clientById[v.clientId]?.name ?? "",
    clientPhone: clientById[v.clientId]?.phone ?? "",
  });

  return Response.json({
    agent: { name: agent.name },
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
      commissionMonth: month.mnt,
      commissionMonthUsd: month.usd,
      commissionYear: commissionSum(soldIn(yearKey)).mnt,
      dealsYear: soldIn(yearKey).length,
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
    // What the system did today: the chatbot's answers and the listings that went out on Facebook.
    day: {
      answers,
      posts: listings.filter((l) => l.postedAt && t(l.postedAt) >= dayStart).map((l) => ({ at: l.postedAt!, title: l.title })),
    },
    waiting: chats.filter((c) => c.state === "waiting"),
    stuckPosts,
    botOn: pages.some((p) => p.active),
    score: months[0].score,
    sharing: dailyTask(listings, groups, shares, dayStart),
  });
}
