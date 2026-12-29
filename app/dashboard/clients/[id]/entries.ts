// Puts together what happened with a client: the agent's notes, the homes they offered, and the chat with the bot.
import type { ChatMessage, ClientChat } from "@/lib/chats";
import type { Client } from "@/lib/crm";

export type Line = Pick<ChatMessage, "role" | "text" | "cards"> & { at: string | null };
export type Entry =
  | { kind: "note"; at: string; text: string }
  | { kind: "offer"; at: string; title: string; url: string }
  | { kind: "chat"; at: string; key: string | null; lines: Line[] };

const CHAT_NOTE = "Чатботоор бичсэн:\n"; // written by saveLead in lib/leads.ts
const OFFER = /^Санал болгосон: ([\s\S]*) \((https?:\/\/\S+)\)$/;
const NEW_CHAT_AFTER_MS = 60 * 60_000; // the same hour of silence as in lib/leads.ts
const same = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 500);

// Newest first. Inside one chat the messages stay in the order they were written.
export function historyOf(notes: Client["notes"], chats: ClientChat[]): Entry[] {
  const out: Entry[] = [];
  for (const { key, messages } of chats) {
    let open: Extract<Entry, { kind: "chat" }> | null = null;
    for (const m of messages) {
      if (!open || new Date(m.at).getTime() - new Date(open.at).getTime() > NEW_CHAT_AFTER_MS) out.push((open = { kind: "chat", at: m.at, key, lines: [] }));
      open.lines.push(m);
      open.at = m.at;
    }
  }
  const kept = chats.flatMap((c) => c.messages).filter((m) => m.role === "user");
  for (const n of notes) {
    const offer = n.text.match(OFFER);
    if (offer) out.push({ kind: "offer", at: n.at, title: offer[1], url: offer[2] });
    else if (!n.text.startsWith(CHAT_NOTE)) out.push({ kind: "note", at: n.at, text: n.text });
    else {
      // The person's words are also kept in a note, because messages are deleted after 30 days.
      // Only what is no longer in the chat itself is shown from there.
      const from = new Date(n.at).getTime() - 5 * 60_000;
      const inChat = new Set(kept.filter((m) => new Date(m.at).getTime() >= from).map((m) => same(m.text)));
      const lines = n.text.slice(CHAT_NOTE.length).split("\n").map((l) => l.replace(/^- /, ""))
        .filter((l) => l && !inChat.has(same(l)) && !inChat.has(same(l.replace(/^«([\s\S]*)» дарсан$/, "$1"))));
      if (lines.length) out.push({ kind: "chat", at: n.at, key: null, lines: lines.map((text) => ({ role: "user", text, cards: [], at: null })) });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
