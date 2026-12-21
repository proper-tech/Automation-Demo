import { addGroup, listGroups, ShareError } from "@/lib/sharing";
import { requireAgent } from "@/lib/session";

// GET → the agent's saved Facebook groups
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({ groups: await listGroups(agent.id) });
}

// POST { url, name? } → save a group
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    return Response.json({ group: await addGroup(agent.id, await req.json()) }, { status: 201 });
  } catch (e) {
    if (e instanceof ShareError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
