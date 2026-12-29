// Conversations of the Messenger chatbot, as the agent sees them on "Чатбот" and on the home page.
// Every query is limited to Pages this agent connected (fb_pages.agent_ids).
import { query, type Row } from "./db";
import type { Listing } from "./listings";

export type ChatState = "waiting" | "agent" | "bot"; // the person asked for the agent; the agent took over; the bot answers
export type Chat = {
  pageId: string; senderId: string; name: string; clientId: string | null; phone: string;
  last: string; at: string; state: ChatState;
  unanswered: boolean; // the bot left the last message to a person
};
export type ChatCard = { id: string; title: string; image: string | null };
export type ChatMessage = { id: number; role: "user" | "assistant"; text: string; at: string; cards: ChatCard[] };

const NO_NAME = "Messenger хэрэглэгч";
const iso = (v: unknown) => new Date(v as string).toISOString();
const mine = (agentId: string) => JSON.stringify([agentId]);

// The name and phone come from the client this agent has; another agent of the same Page sees neither.
const CLIENT = `LEFT JOIN bot_clients bc ON bc.page_id = t.page_id AND bc.sender_id = t.sender_id AND bc.owner_id = $2
  LEFT JOIN clients c ON c.id = bc.client_id`;

const toChat = (r: Row): Chat => ({
  pageId: r.page_id, senderId: r.sender_id, name: r.name ?? NO_NAME, clientId: r.client_id ?? null, phone: r.phone ?? "",
  last: r.last ?? "", at: iso(r.at), unanswered: r.last_role === "user", state: r.by_agent === null ? "bot" : r.by_agent ? "agent" : "waiting",
});

// People who wrote in the last 30 days (messages are deleted after that). Those waiting for the agent come first.
export async function listChats(agentId: string, limit = 60): Promise<Chat[]> {
  const rows = await query(
    `WITH pages AS (SELECT id FROM fb_pages WHERE agent_ids @> $1::text::jsonb),
     last_message AS (
       SELECT DISTINCT ON (m.page_id, m.sender_id) m.page_id, m.sender_id, m.created_at, m.role
       FROM bot_messages m JOIN pages ON pages.id = m.page_id ORDER BY m.page_id, m.sender_id, m.id DESC),
     paused AS (SELECT h.* FROM bot_handoffs h JOIN pages ON pages.id = h.page_id WHERE h.until > now()),
     t AS (
       SELECT COALESCE(l.page_id, p.page_id) AS page_id, COALESCE(l.sender_id, p.sender_id) AS sender_id, l.created_at, l.role, p.by_agent
       FROM last_message l FULL JOIN paused p ON p.page_id = l.page_id AND p.sender_id = l.sender_id)
     SELECT t.page_id, t.sender_id, t.by_agent, t.role AS last_role, COALESCE(t.created_at, bc.last_at, now()) AS at, bc.client_id, c.name, c.phone,
       (SELECT u.content FROM bot_messages u WHERE u.page_id = t.page_id AND u.sender_id = t.sender_id AND u.role = 'user' ORDER BY u.id DESC LIMIT 1) AS last
     FROM t ${CLIENT}
     ORDER BY (t.by_agent IS NOT NULL AND NOT t.by_agent) DESC, 4 DESC LIMIT $3`,
    [mine(agentId), agentId, limit],
  );
  return rows.map(toChat);
}

export async function hasChat(pageId: string, senderId: string) {
  const rows = await query(
    `SELECT 1 FROM bot_messages WHERE page_id = $1 AND sender_id = $2
     UNION ALL SELECT 1 FROM bot_clients WHERE page_id = $1 AND sender_id = $2
     UNION ALL SELECT 1 FROM bot_handoffs WHERE page_id = $1 AND sender_id = $2 LIMIT 1`, [pageId, senderId]);
  return rows.length > 0;
}

// The caller checks first that the Page belongs to the agent (getPageForAgent).
export async function chatMessages(pageId: string, senderId: string, listings: Listing[]): Promise<ChatMessage[]> {
  const rows = await query(
    `SELECT id, role, content, created_at FROM bot_messages WHERE page_id = $1 AND sender_id = $2 ORDER BY id DESC LIMIT 100`,
    [pageId, senderId],
  );
  return rows.reverse().map((r) => ({ id: Number(r.id), role: r.role, at: iso(r.created_at), ...withCards(r.role, r.content, listings) }));
}

// Listings the bot sent are kept as numbered lines (cardsAsText in lib/botSearch.ts). A line whose listing is
// still there is shown as a card again; any other line stays text.
function withCards(role: string, content: string, listings: Listing[]) {
  const cards: ChatCard[] = [];
  if (role !== "assistant") return { text: content, cards };
  const text = content.split("\n").filter((line) => {
    if (!/^\d+\. /.test(line)) return true;
    const l = listings.find((x) => x.title && line.includes(`, ${x.title}. `));
    if (l) cards.push({ id: l.id, title: line.replace(/^\d+\. /, ""), image: l.images[0] ?? null });
    return !l;
  }).join("\n");
  return { text, cards };
}

// ---- Today, for the home page and the line under the chatbot's title ---------------------

export type BotAnswer = { at: string; name: string; asked: string };

export async function answersSince(agentId: string, since: number): Promise<BotAnswer[]> {
  const rows = await query(
    `SELECT t.created_at, c.name,
       (SELECT u.content FROM bot_messages u WHERE u.page_id = t.page_id AND u.sender_id = t.sender_id AND u.role = 'user' AND u.id < t.id ORDER BY u.id DESC LIMIT 1) AS asked
     FROM bot_messages t JOIN fb_pages p ON p.id = t.page_id AND p.agent_ids @> $1::text::jsonb ${CLIENT}
     WHERE t.role = 'assistant' AND t.created_at >= $3 ORDER BY t.id`,
    [mine(agentId), agentId, new Date(since).toISOString()],
  );
  return rows.map((r) => ({ at: iso(r.created_at), name: r.name ?? NO_NAME, asked: r.asked ?? "" }));
}

// ---- One client's page ---------------------

export type ClientChat = { key: string; messages: ChatMessage[] }; // key: pageId.senderId, as in /dashboard/bot?chat=

// What this client and the bot wrote to each other. Only through Pages the agent still has.
export async function clientChats(agentId: string, clientId: string, listings: Listing[]): Promise<ClientChat[]> {
  const rows = await query(
    `SELECT b.page_id, b.sender_id FROM bot_clients b JOIN fb_pages p ON p.id = b.page_id AND p.agent_ids @> $1::text::jsonb
     WHERE b.owner_id = $2 AND b.client_id = $3`, [mine(agentId), agentId, clientId]);
  return Promise.all(rows.map(async (r) => ({ key: `${r.page_id}.${r.sender_id}`, messages: await chatMessages(r.page_id, r.sender_id, listings) })));
}
