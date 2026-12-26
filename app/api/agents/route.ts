import { createInvite, createReset, pendingInvites } from "@/lib/accessLinks";
import { listBranches } from "@/lib/branches";
import { AuthError, isFixedAdmin, listAgents, requireAdmin, roleOf } from "@/lib/session";

// GET → every agent, the branches and the invites still waiting (admins only)
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const agents = (await listAgents()).map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    phone: a.phone,
    role: roleOf(a),
    branchId: a.branchId,
    // Roles the page must not offer to change: yourself, and admins set on the server.
    locked: a.id === admin.id ? "self" : isFixedAdmin(a) ? "fixed" : null,
    listings: a.listings,
  }));
  return Response.json({ agents, branches: await listBranches(), invites: await pendingInvites() });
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
