import { hasAgents, signUpWithInvite } from "@/lib/accessLinks";
import { claimUnowned } from "@/lib/listings";
import { AuthError, publicAgent, signUp, startSession } from "@/lib/session";

// POST { token, name, password, phone?, agency? } → creates the invited agent's account and logs in.
// Only the very first account on an empty database needs no invite; it sends its own email and becomes the admin.
export async function POST(req: Request) {
  try {
    const input = await req.json();
    const isFirst = !(await hasAgents());
    const agent = isFirst ? await signUp(input, "admin") : await signUpWithInvite(input);
    if (isFirst) await claimUnowned(agent.id);
    await startSession(agent.id);
    return Response.json({ agent: publicAgent(agent) }, { status: 201 });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
