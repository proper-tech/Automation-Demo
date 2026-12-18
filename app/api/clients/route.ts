import { createClient, listClients } from "@/lib/crm";
import { requireAgent } from "@/lib/session";

export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({ clients: await listClients(agent.id) });
}

// POST { name, phone?, need?, propertyType?, budget?, district?, rooms?, stage?, source?, nextFollowUp?, note? }
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    return Response.json({ client: await createClient(agent.id, await req.json()) }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
