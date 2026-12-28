import { answersSince, chatMessages, listChats } from "@/lib/chats";
import { listClients } from "@/lib/crm";
import { getPageForAgent } from "@/lib/fbPages";
import { errorResponse } from "@/lib/graph";
import { chatPerson } from "@/lib/leads";
import { listListings } from "@/lib/listings";
import { dayStartOf, tzOf } from "@/lib/period";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET ?tz= → everyone who wrote to this agent's Pages, and what the bot did today
// GET ?pageId=&senderId= → one conversation, with a link that opens it in Messenger
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const q = new URL(req.url).searchParams;
    const pageId = q.get("pageId");
    const senderId = q.get("senderId");
    if (pageId && senderId) {
      const page = await getPageForAgent(agent.id, pageId);
      if (!page) return Response.json({ error: "Хуудас олдсонгүй" }, { status: 404 });
      const [person, listings] = await Promise.all([chatPerson(page, senderId), listListings({ ownerId: agent.id })]);
      return Response.json({ messages: await chatMessages(pageId, senderId, listings), url: person.url, snippet: person.snippet });
    }
    const since = dayStartOf(tzOf(req));
    const [chats, answers, clients] = await Promise.all([listChats(agent.id), answersSince(agent.id, since), listClients(agent.id)]);
    const fresh = clients.filter((c) => c.source === "Чатбот" && new Date(c.createdAt).getTime() >= since);
    return Response.json({ chats, today: { answers: answers.length, clients: fresh.length, phones: fresh.filter((c) => c.phone).length } });
  } catch (err) {
    return errorResponse(err);
  }
}
