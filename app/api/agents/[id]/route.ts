import { AuthError, requireAdmin, ROLES, roleOf, setRole, type Role } from "@/lib/session";

// PATCH { role: "admin" | "agent" } → change someone's role (admins only)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const { role } = await req.json().catch(() => ({}));
  if (!ROLES.includes(role)) return Response.json({ error: "Эрх буруу байна" }, { status: 400 });
  try {
    const agent = await setRole(admin.id, (await params).id, role as Role);
    return Response.json({ id: agent.id, role: roleOf(agent) });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
