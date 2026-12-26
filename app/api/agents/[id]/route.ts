import { AuthError, requireAdmin, ROLES, roleOf, setAccess, type Role } from "@/lib/session";

// PATCH { role?: "admin" | "broker" | "agent", branchId?: string | null } → change someone's role or branch (admins only)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const body = await req.json().catch(() => ({}));
  const change: { role?: Role; branchId?: string | null } = {};
  if ("role" in body) {
    if (!ROLES.includes(body.role)) return Response.json({ error: "Эрх буруу байна" }, { status: 400 });
    change.role = body.role;
  }
  if ("branchId" in body) {
    if (body.branchId !== null && typeof body.branchId !== "string") return Response.json({ error: "Салбар буруу байна" }, { status: 400 });
    change.branchId = body.branchId || null;
  }
  if (Object.keys(change).length === 0) return Response.json({ error: "Өөрчлөх зүйл алга" }, { status: 400 });
  try {
    const agent = await setAccess(admin.id, (await params).id, change);
    return Response.json({ id: agent.id, role: roleOf(agent), branchId: agent.branchId });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
