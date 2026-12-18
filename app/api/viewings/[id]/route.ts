import { deleteViewing, updateViewing } from "@/lib/crm";
import { requireAgent } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Үзлэг олдсонгүй" }, { status: 404 });

// PATCH { status?, feedback?, note?, at? }
export async function PATCH(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const viewing = await updateViewing(agent.id, (await params).id, await req.json());
  return viewing ? Response.json({ viewing }) : notFound();
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return (await deleteViewing(agent.id, (await params).id)) ? Response.json({ ok: true }) : notFound();
}
