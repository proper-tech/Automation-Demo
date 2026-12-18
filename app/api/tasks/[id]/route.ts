import { deleteTask, updateTask } from "@/lib/insights";
import { requireAgent } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Олдсонгүй" }, { status: 404 });

// PATCH { done?, text?, due? }
export async function PATCH(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const task = await updateTask(agent.id, (await params).id, await req.json().catch(() => ({})));
  return task ? Response.json({ task }) : notFound();
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return (await deleteTask(agent.id, (await params).id)) ? Response.json({ ok: true }) : notFound();
}
