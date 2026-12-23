import { listClients, listViewings } from "@/lib/crm";
import { statistics } from "@/lib/insights";
import { opensFor } from "@/lib/linkOpens";
import { listListings } from "@/lib/listings";
import { tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";

// GET ?tz= → results by quarter for every year with data, plus averages over all time
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listings = await listListings({ ownerId: agent.id });
  const [clients, viewings, opens] = await Promise.all([listClients(agent.id), listViewings(agent.id), opensFor(listings.map((l) => l.id))]);
  return Response.json(statistics({ listings, clients, viewings, opens }, tzOf(req)));
}
