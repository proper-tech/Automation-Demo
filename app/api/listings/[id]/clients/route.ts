import { appOrigin } from "@/lib/auth";
import { listClients } from "@/lib/crm";
import { getListing } from "@/lib/listings";
import { clientMessage, matchClients, needText, onMarket } from "@/lib/match";
import { requireAgent } from "@/lib/session";

export type MatchedClient = {
  id: string; name: string; phone: string; stage: string; need: string;
  notes: string[]; // what does not fit
  offered: boolean; // the agent already sent them this listing
  message: string;
};

// GET → { title, open, clients }: this agent's clients who may want the listing, each with a message ready to send
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await getListing((await params).id);
  if (!listing || listing.ownerId !== agent.id) return Response.json({ error: "Зар олдсонгүй" }, { status: 404 });
  const path = `/p/${listing.id}`;
  const clients: MatchedClient[] = matchClients(listing, await listClients(agent.id)).map(({ client: c, notes }) => ({
    id: c.id, name: c.name, phone: c.phone, stage: c.stage, need: needText(c), notes,
    offered: c.notes.some((n) => n.text.includes(path)),
    message: clientMessage(listing, c, appOrigin(req) + path, agent.name),
  }));
  return Response.json({ title: listing.title, open: onMarket(listing), clients });
}
