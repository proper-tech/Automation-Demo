import { getGoal, setGoal } from "@/lib/goals";
import { commissionSum, soldListings } from "@/lib/insights";
import { listListings } from "@/lib/listings";
import { localDay, tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";

// GET ?tz= → this month's goal and how far the agent has come
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const tz = tzOf(req);
  const today = localDay(Date.now(), tz);
  const month = today.slice(0, 7);
  const [y, m, d] = today.split("-").map(Number);
  const listings = await listListings({ ownerId: agent.id });
  const sold = soldListings(listings).filter((l) => localDay(l.soldAt!, tz).startsWith(month));
  const money = commissionSum(sold);
  return Response.json({
    month,
    daysLeft: new Date(Date.UTC(y, m, 0)).getUTCDate() - d,
    goal: await getGoal(agent.id, month),
    done: {
      commission: money.mnt,
      commissionUsd: money.usd,
      deals: sold.length,
      listings: listings.filter((l) => localDay(l.createdAt, tz).startsWith(month)).length,
    },
  });
}

// PUT ?tz= { commission, deals, listings } → sets this month's goal (empty = no goal). Later months keep it.
export async function PUT(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = await req.json().catch(() => ({}));
  return Response.json({ goal: await setGoal(agent.id, localDay(Date.now(), tzOf(req)).slice(0, 7), body) });
}
