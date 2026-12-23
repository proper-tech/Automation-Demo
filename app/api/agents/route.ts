import { createInvite, createReset, pendingInvites } from "@/lib/accessLinks";
import { AuthError, isAdmin, requireAgent, type Agent } from "@/lib/session";
import { readJson } from "@/lib/store";

async function requireAdmin() {
  const agent = await requireAgent();
  if (agent instanceof Response || isAdmin(agent)) return agent;
  return Response.json({ error: "Энэ хуудас зөвхөн админд нээлттэй" }, { status: 403 });
}

// GET → every agent and the invites still waiting (admins only)
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const agents = (await readJson<Agent[]>("agents.json", [])).map(({ id, name, email, phone }) => ({ id, name, email, phone }));
  return Response.json({ agents, invites: await pendingInvites() });
}

// POST { kind: "invite", email } or { kind: "reset", agentId } → { token, email, expiresAt }
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const body = await req.json();
    const link = body.kind === "reset" ? await createReset(body.agentId) : await createInvite(body.email);
    return Response.json(link, { status: 201 });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
