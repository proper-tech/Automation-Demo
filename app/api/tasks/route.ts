import { requireAgent } from "@/lib/session";
import { createTask, listTasks } from "@/lib/tasks";

export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({ tasks: await listTasks(agent.id) });
}

// POST { text, due?: "YYYY-MM-DD" }
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    return Response.json({ task: await createTask(agent.id, await req.json()) }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
