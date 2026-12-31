import { findTopics, MAX_QUESTION } from "@/lib/help";
import { requireAgent, roleOf } from "@/lib/session";

export const maxDuration = 30;

// POST { text, previous } → { ids }: which help topics (lib/helpGuide.ts) answer the question.
// Only ids go back. The browser shows its own copy of the text, so no AI words ever reach the page.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = (await req.json().catch(() => null)) ?? {};
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_QUESTION) : "";
  if (!text) return Response.json({ error: "Асуултаа бичнэ үү" }, { status: 400 });
  return Response.json({ ids: await findTopics({ id: agent.id, role: roleOf(agent) }, text, body.previous) });
}
