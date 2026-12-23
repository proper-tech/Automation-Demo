import { deleteAccount } from "@/lib/account";
import { AuthError, endSession, publicAgent, requireAgent, updateProfile } from "@/lib/session";

export const maxDuration = 60;

// GET → the logged-in agent's profile
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({ agent: publicAgent(agent) });
}

// PATCH { name?, phone?, agency?, currentPassword?, newPassword? }
export async function PATCH(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const updated = await updateProfile(agent.id, await req.json());
    return updated ? Response.json({ agent: publicAgent(updated) }) : Response.json({ error: "Олдсонгүй" }, { status: 404 });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// DELETE { password } → permanently removes the account and everything that belongs to it
export async function DELETE(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const { password } = await req.json().catch(() => ({}));
    await deleteAccount(agent.id, password);
    await endSession();
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
