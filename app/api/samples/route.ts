import { addSamples, removeSamples } from "@/lib/samples";
import { requireAgent } from "@/lib/session";

// POST → load the sample listings, clients and viewings into the agent's own account
export async function POST() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  await addSamples(agent);
  return Response.json({ ok: true }, { status: 201 });
}

// DELETE → remove them again; real records stay
export async function DELETE() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  await removeSamples(agent.id);
  return Response.json({ ok: true });
}
