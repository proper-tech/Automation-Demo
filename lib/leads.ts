// People who write to a Page's chatbot become clients of the agent (the first one who connected the Page).
// Messenger never says that a chat is over, so the client is saved at the first real message and what they
// write is added to one note per conversation.
import crypto from "crypto";
import { insert, patch, query, tx } from "./db";
import type { PageWithToken } from "./fbPages";
import { graphGet } from "./graph";
import { str } from "./input";
import { LIMITS } from "./limits";

const NEW_CHAT_AFTER_MS = 60 * 60_000; // a longer silence starts a new note
const NOTE_TITLE = "Чатботоор бичсэн:";

type Conversation = { link?: string; snippet?: string; participants?: { data?: { id?: string; name?: string }[] } };

// Who the person is, read live from Facebook. Facebook may refuse, so everything can be missing.
export async function chatPerson(page: PageWithToken, senderId: string) {
  try {
    const data = await graphGet(`${page.id}/conversations`, page.token, {
      platform: "messenger",
      user_id: senderId,
      fields: "link,snippet,participants",
    });
    const c = (data.data as Conversation[] | undefined)?.[0];
    const link = c?.link ? new URL(c.link, "https://www.facebook.com") : null;
    return {
      name: c?.participants?.data?.find((p) => p.id !== page.id)?.name ?? null,
      snippet: c?.snippet ?? "",
      url: link?.protocol === "https:" ? link.href : null,
    };
  } catch {
    return { name: null, snippet: "", url: null };
  }
}

// A Mongolian phone number in a message: 8 digits, with or without +976. "85000000" is a price, not a phone.
export function findPhone(text: string) {
  for (const m of text.matchAll(/(?<!\d)(?:\+?976[\s-]?)?([5-9]\d{3}[\s-]?\d{4}|[5-9]\d(?:[\s-]\d{2}){3})(?!\d)/g)) {
    const digits = m[1].replace(/\D/g, "");
    if (!digits.endsWith("0000")) return digits;
  }
  return "";
}

export async function saveLead(page: PageWithToken, senderId: string, said: string) {
  const ownerId = page.agentIds[0];
  if (!ownerId) return;
  const key = [page.id, senderId, ownerId];
  const known = await query(`SELECT 1 FROM bot_clients WHERE page_id = $1 AND sender_id = $2 AND owner_id = $3`, key);
  // Asked before the transaction, so a slow answer from Facebook holds no lock.
  const name = known.length ? "" : (await chatPerson(page, senderId)).name || `Messenger хэрэглэгч (…${senderId.slice(-4)})`;
  const phone = findPhone(said);
  const line = `- ${said.replace(/\s+/g, " ").slice(0, 500)}`;

  await tx(async (q) => {
    const now = new Date().toISOString();
    // Two messages can arrive together: only one of them adds the row, the other waits for it here.
    const first = await q(
      `INSERT INTO bot_clients (page_id, sender_id, owner_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING page_id`, key);
    const [link] = await q(
      `SELECT client_id, note_id, last_at FROM bot_clients WHERE page_id = $1 AND sender_id = $2 AND owner_id = $3 FOR UPDATE`, key);
    let clientId: string | null = link.client_id;
    if (first.length) {
      clientId = crypto.randomUUID();
      await insert(q, "clients", {
        id: clientId, ownerId, name: str(name, LIMITS.clientName), phone, source: "Чатбот", createdAt: now, updatedAt: now,
      });
    }
    if (!clientId) return; // the agent deleted this client: they are not added again

    let noteId = link.note_id;
    const sameChat = noteId && Date.now() - new Date(link.last_at).getTime() < NEW_CHAT_AFTER_MS;
    const added = sameChat
      ? await q(`UPDATE client_notes SET text = text || $2::text WHERE id = $1 AND length(text) + length($2::text) <= $3::int RETURNING id`,
          [noteId, `\n${line}`, LIMITS.clientNote])
      : [];
    if (!added.length) noteId = (await insert(q, "client_notes", { clientId, at: now, text: `${NOTE_TITLE}\n${line}` }))!.id;
    await patch(q, "bot_clients", { pageId: page.id, senderId, ownerId }, { clientId, noteId, lastAt: now });
    // A phone number the agent already has is never replaced.
    await q(`UPDATE clients SET updated_at = $2, phone = CASE WHEN phone = '' THEN $3::text ELSE phone END WHERE id = $1`, [clientId, now, phone]);
  });
}
