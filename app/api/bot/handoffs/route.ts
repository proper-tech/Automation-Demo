import { endHandoff, getPageForAgent, listHandoffs, startHandoff } from "@/lib/fbPages";
import { hasChat } from "@/lib/chats";
import { errorResponse } from "@/lib/graph";
import { chatPerson } from "@/lib/leads";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

const NOT_FOUND = "Хуудас олдсонгүй";

// GET ?pageId → chats where the bot is paused because the person asked for the agent
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const page = await getPageForAgent(agent.id, new URL(req.url).searchParams.get("pageId") ?? "");
    if (!page) return Response.json({ error: NOT_FOUND }, { status: 404 });
    const chats = await listHandoffs(page.id);
    return Response.json({
      chats: await Promise.all(chats.map(async (c) => ({ ...c, ...(await chatPerson(page, c.senderId)) }))),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

// POST { pageId, senderId, asked? } → the bot goes silent for this person so the agent can answer.
// asked: true puts back a request the agent had just marked as done.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json().catch(() => null);
    if (!body?.pageId || !body?.senderId) {
      return Response.json({ error: "pageId, senderId шаардлагатай" }, { status: 400 });
    }
    const page = await getPageForAgent(agent.id, String(body.pageId));
    if (!page) return Response.json({ error: NOT_FOUND }, { status: 404 });
    if (!(await hasChat(page.id, String(body.senderId)))) return Response.json({ error: "Чат олдсонгүй" }, { status: 404 });
    await startHandoff(page.id, String(body.senderId), page.config.handoffHours, body.asked !== true);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

// DELETE { pageId, senderId } → the bot answers this person again, from their next message
export async function DELETE(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json().catch(() => null);
    if (!body?.pageId || !body?.senderId) {
      return Response.json({ error: "pageId, senderId шаардлагатай" }, { status: 400 });
    }
    const page = await getPageForAgent(agent.id, String(body.pageId));
    if (!page) return Response.json({ error: NOT_FOUND }, { status: 404 });
    await endHandoff(page.id, String(body.senderId));
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
