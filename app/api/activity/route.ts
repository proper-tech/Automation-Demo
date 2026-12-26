import { listClients, listViewings } from "@/lib/crm";
import { activityFeed } from "@/lib/insights";
import { listListings } from "@/lib/listings";
import { requireAgent } from "@/lib/session";
import { listShares } from "@/lib/sharing";

// GET → { items } newest first
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const [listings, clients, viewings, shares] = await Promise.all([
    listListings({ ownerId: agent.id }), listClients(agent.id), listViewings(agent.id), listShares(agent.id),
  ]);
  return Response.json({ items: activityFeed({ listings, clients, viewings, shares }) });
}
