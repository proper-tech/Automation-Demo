import { createTask, listTasks } from "@/lib/insights";
import { requireAgent } from "@/lib/session";

// GET → { tasks } of the logged-in agent (open first, by due date)
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({ tasks: await listTasks(agent.id) });
}

// POST { text, due? } → { task }
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    return Response.json({ task: await createTask(agent.id, await req.json()) }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
