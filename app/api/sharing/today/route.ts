import { listListings } from "@/lib/listings";
import { tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";
import { dailyTask, listGroups, listShares } from "@/lib/sharing";

// GET ?tz=<getTimezoneOffset()> → today's sharing progress, for the reminder check.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const tz = tzOf(req);
  const localNow = new Date(Date.now() - tz * 60_000);
  const dayStart = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()) + tz * 60_000;
  const [listings, groups, shares] = await Promise.all([listListings({ ownerId: agent.id }), listGroups(agent.id), listShares(agent.id)]);
  return Response.json(dailyTask(listings, groups, shares, dayStart));
}
