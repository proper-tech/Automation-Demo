import { deleteBranch, renameBranch } from "@/lib/branches";
import { AuthError, requireAdmin } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Салбар олдсонгүй" }, { status: 404 });

// PATCH { name } (admins only)
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const body = await req.json().catch(() => ({}));
    const branch = await renameBranch((await params).id, body.name);
    return branch ? Response.json({ branch }) : notFound();
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// DELETE → removes a branch nobody belongs to (admins only)
export async function DELETE(_req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    return (await deleteBranch((await params).id)) ? Response.json({ ok: true }) : notFound();
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
