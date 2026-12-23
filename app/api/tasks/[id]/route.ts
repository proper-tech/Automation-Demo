import { requireAgent } from "@/lib/session";
import { deleteTask, setTaskDone } from "@/lib/tasks";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Ажил олдсонгүй" }, { status: 404 });

// PATCH { done: boolean }
export async function PATCH(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = await req.json().catch(() => ({}));
  const task = await setTaskDone(agent.id, (await params).id, body.done === true);
  return task ? Response.json({ task }) : notFound();
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return (await deleteTask(agent.id, (await params).id)) ? Response.json({ ok: true }) : notFound();
}
