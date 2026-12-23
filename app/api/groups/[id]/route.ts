import { deleteGroup, renameGroup, ShareError } from "@/lib/sharing";
import { requireAgent } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Групп олдсонгүй" }, { status: 404 });

// PATCH { name }
export async function PATCH(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const group = await renameGroup(agent.id, (await params).id, (await req.json()).name);
    return group ? Response.json({ group }) : notFound();
  } catch (e) {
    if (e instanceof ShareError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return (await deleteGroup(agent.id, (await params).id)) ? Response.json({ ok: true }) : notFound();
}
