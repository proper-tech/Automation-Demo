import { listViewings } from "@/lib/crm";
import { listingHealth } from "@/lib/insights";
import { countingSince, opensFor } from "@/lib/linkOpens";
import { listListings } from "@/lib/listings";
import { tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";
import { listGroups, listShares } from "@/lib/sharing";

// GET ?tz= → { rows, countingSince }: days listed, link opens, viewings and tips for each active listing
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listings = await listListings({ ownerId: agent.id });
  const [viewings, shares, groups, opens, since] = await Promise.all([
    listViewings(agent.id), listShares(agent.id), listGroups(agent.id), opensFor(listings.map((l) => l.id)), countingSince(),
  ]);
  return Response.json({ rows: listingHealth({ listings, viewings, shares, groups, opens, countingSince: since }, tzOf(req)), countingSince: since });
}
