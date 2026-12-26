import { createBranch } from "@/lib/branches";
import { AuthError, requireAdmin } from "@/lib/session";

// POST { name } → a new branch (admins only). The list comes with GET /api/agents.
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const body = await req.json().catch(() => ({}));
    return Response.json({ branch: await createBranch(body.name) }, { status: 201 });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
