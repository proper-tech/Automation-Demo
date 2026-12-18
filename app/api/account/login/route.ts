import { AuthError, logIn, publicAgent, startSession } from "@/lib/session";

// POST { email, password }
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const agent = await logIn(body.email, body.password);
    await startSession(agent.id);
    return Response.json({ agent: publicAgent(agent) });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    throw e;
  }
}
