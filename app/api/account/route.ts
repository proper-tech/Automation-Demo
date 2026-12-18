import { AuthError, endSession, publicAgent, requireAgent, updateProfile, verifyPassword } from "@/lib/session";
import { deleteAgentAccount } from "@/lib/deletion";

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

// DELETE { password } → permanently delete the agent's account and all their data.
export async function DELETE(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = await req.json().catch(() => ({}));
  if (!(await verifyPassword(agent, body.password))) {
    return Response.json({ error: "Нууц үг буруу байна" }, { status: 400 });
  }
  await deleteAgentAccount(agent.id);
  await endSession();
  return Response.json({ ok: true });
}
