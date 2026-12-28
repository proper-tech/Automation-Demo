import { listClients, listViewings } from "@/lib/crm";
import { kpiMonths, saveTargets } from "@/lib/kpi";
import { listListings } from "@/lib/listings";
import { localDay, tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";
import { listShares } from "@/lib/sharing";

// GET ?tz= → the last six months, oldest first
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const [listings, clients, viewings, shares] = await Promise.all([
    listListings({ ownerId: agent.id }), listClients(agent.id), listViewings(agent.id), listShares(agent.id),
  ]);
  return Response.json(await kpiMonths(agent.id, { listings, clients, viewings, shares }, tzOf(req)));
}

// PUT ?tz= { commission, viewings, deals, listings, shares } → targets from this month on
export async function PUT(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const error = await saveTargets(agent.id, localDay(Date.now(), tzOf(req)).slice(0, 7), await req.json().catch(() => ({})));
  return error ? Response.json({ error }, { status: 400 }) : Response.json({ ok: true });
}
