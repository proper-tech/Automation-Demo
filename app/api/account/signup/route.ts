import { claimUnowned } from "@/lib/listings";
import { AuthError, publicAgent, signUp, startSession } from "@/lib/session";
import { readJson } from "@/lib/store";

// POST { name, email, password, phone?, agency? } → creates the account and logs in.
export async function POST(req: Request) {
  try {
    const isFirst = (await readJson<unknown[]>("agents.json", [])).length === 0;
    const agent = await signUp(await req.json());
    if (isFirst) await claimUnowned(agent.id);
    await startSession(agent.id);
    return Response.json({ agent: publicAgent(agent) }, { status: 201 });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
