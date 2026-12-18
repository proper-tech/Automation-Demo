import { setGoal } from "@/lib/insights";
import { requireAgent } from "@/lib/session";

// PUT { monthlyCommission: number | null } → the agent's monthly commission goal (₮)
export async function PUT(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = await req.json().catch(() => ({}));
  return Response.json({ monthlyCommission: await setGoal(agent.id, body.monthlyCommission) });
}
