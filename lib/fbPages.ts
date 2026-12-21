// Facebook Pages connected by agents, their chatbot settings, and the bot's working state.
// Stored with the same JSON-file store as the rest of the app (data/fb-pages.json, data/fb-bot-state.json).
// Page tokens are encrypted at rest and never sent to the browser.
import { BotConfig, sanitizeConfig } from "./botConfig";
import { decrypt, encrypt } from "./crypto";
import { locked, readJson, update, writeJson } from "./store";

const PAGES_FILE = "fb-pages.json";
const STATE_FILE = "fb-bot-state.json";

type StoredPage = {
  id: string;
  name: string;
  pictureUrl: string | null;
  tokenEnc: string;
  agentIds: string[]; // agents who connected this Page; the first one pays for AI replies
  config: unknown;
  active: boolean;
  lastError: string | null;
  updatedAt: string;
};

export type PageRecord = {
  id: string;
  name: string;
  pictureUrl: string | null;
  agentIds: string[];
  config: BotConfig;
  active: boolean;
  lastError: string | null;
};
export type PageWithToken = PageRecord & { token: string };

const toRecord = (p: StoredPage): PageRecord => ({
  id: p.id,
  name: p.name,
  pictureUrl: p.pictureUrl ?? null,
  agentIds: p.agentIds ?? [],
  config: sanitizeConfig(p.config),
  active: Boolean(p.active),
  lastError: p.lastError ?? null,
});

// ---- Pages ----------------------------------------------------------------------

// Called after "Connect Facebook": remember the Pages this agent granted, with fresh tokens.
// Existing settings and on/off state are kept.
export function syncAgentPages(
  agentId: string,
  pages: { id: string; name: string; pictureUrl: string | null; token: string }[],
) {
  return update<StoredPage, void>(PAGES_FILE, (rows) => {
    for (const p of pages) {
      const row = rows.find((r) => r.id === p.id);
      if (row) {
        row.name = p.name;
        row.pictureUrl = p.pictureUrl;
        row.tokenEnc = encrypt(p.token);
        row.lastError = null;
        row.updatedAt = new Date().toISOString();
        if (!row.agentIds.includes(agentId)) row.agentIds.push(agentId);
      } else {
        rows.push({
          id: p.id,
          name: p.name,
          pictureUrl: p.pictureUrl,
          tokenEnc: encrypt(p.token),
          agentIds: [agentId],
          config: {},
          active: false,
          lastError: null,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  });
}

export async function listPages(agentId: string): Promise<PageRecord[]> {
  const rows = await readJson<StoredPage[]>(PAGES_FILE, []);
  return rows
    .filter((r) => r.agentIds?.includes(agentId))
    .map(toRecord)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function withToken(row: StoredPage): PageWithToken {
  return { ...toRecord(row), token: decrypt(row.tokenEnc) };
}

// Every per-Page API goes through this: an agent can only reach Pages they connected.
export async function getPageForAgent(agentId: string, pageId: string): Promise<PageWithToken | null> {
  const row = (await readJson<StoredPage[]>(PAGES_FILE, [])).find((r) => r.id === pageId);
  return row && row.agentIds?.includes(agentId) ? withToken(row) : null;
}

// Used by the webhook (no agent involved).
export async function getPageById(pageId: string): Promise<PageWithToken | null> {
  const row = (await readJson<StoredPage[]>(PAGES_FILE, [])).find((r) => r.id === pageId);
  return row ? withToken(row) : null;
}

function patchPage(pageId: string, fn: (row: StoredPage) => void) {
  return update<StoredPage, void>(PAGES_FILE, (rows) => {
    const row = rows.find((r) => r.id === pageId);
    if (row) fn(row);
  });
}

export const saveConfig = (pageId: string, config: BotConfig) =>
  patchPage(pageId, (r) => {
    r.config = config;
    r.updatedAt = new Date().toISOString();
  });

export const setActive = (pageId: string, active: boolean) =>
  patchPage(pageId, (r) => {
    r.active = active;
    r.lastError = null;
  });

export const setLastError = (pageId: string, message: string | null) =>
  patchPage(pageId, (r) => {
    r.lastError = message ? message.slice(0, 500) : null;
  });

// Removes the agent's link to a Page; deletes the Page and its chat data when nobody else uses it.
export async function removeMembership(agentId: string, pageId: string) {
  const deleted = await update<StoredPage, boolean>(PAGES_FILE, (rows) => {
    const i = rows.findIndex((r) => r.id === pageId);
    if (i < 0) return false;
    rows[i].agentIds = rows[i].agentIds.filter((a) => a !== agentId);
    if (rows[i].agentIds.length > 0) return false;
    rows.splice(i, 1);
    return true;
  });
  if (deleted) {
    await mutateState((s) => {
      for (const k of Object.keys(s.chats)) if (k.startsWith(`${pageId}:`)) delete s.chats[k];
      for (const k of Object.keys(s.handoffs)) if (k.startsWith(`${pageId}:`)) delete s.handoffs[k];
    });
  }
  return deleted;
}

// ---- Bot state ------------------------------------------------------------------

type Turn = { role: "user" | "assistant"; content: string; at: number };
type State = {
  events: Record<string, number>; // event id → time seen
  handoffs: Record<string, number>; // "<pageId>:<senderId>" → until (ms)
  chats: Record<string, Turn[]>; // "<pageId>:<senderId>" → recent turns
};

const DAY = 86_400_000;
const emptyState = (): State => ({ events: {}, handoffs: {}, chats: {} });

async function readState(): Promise<State> {
  const s = await readJson<Partial<State>>(STATE_FILE, {});
  return { events: s.events ?? {}, handoffs: s.handoffs ?? {}, chats: s.chats ?? {} };
}

function mutateState<R>(fn: (s: State) => R): Promise<R> {
  return locked(async () => {
    const s = await readState().catch(emptyState);
    const result = fn(s);
    await writeJson(STATE_FILE, s);
    return result;
  });
}

// True the first time an event id is seen. Facebook retries deliveries, so every event is deduplicated.
export function firstTime(eventId: string) {
  return mutateState((s) => {
    if (s.events[eventId]) return false;
    const now = Date.now();
    s.events[eventId] = now;
    const ids = Object.keys(s.events);
    if (ids.length > 5000) {
      for (const id of ids) if (now - s.events[id] > 3 * DAY) delete s.events[id];
    }
    return true;
  });
}

const thread = (pageId: string, senderId: string) => `${pageId}:${senderId}`;

// Last few turns from the past 24 hours.
export async function recentMessages(pageId: string, senderId: string, limit = 6) {
  const turns = (await readState()).chats[thread(pageId, senderId)] ?? [];
  const cutoff = Date.now() - DAY;
  return turns
    .filter((t) => t.at > cutoff)
    .slice(-limit)
    .map(({ role, content }) => ({ role, content }));
}

export function addMessages(pageId: string, senderId: string, userText: string, reply: string) {
  return mutateState((s) => {
    const now = Date.now();
    const key = thread(pageId, senderId);
    s.chats[key] = [
      ...(s.chats[key] ?? []),
      { role: "user" as const, content: userText, at: now },
      { role: "assistant" as const, content: reply, at: now },
    ].slice(-12);
    // Conversations idle for a week are dropped.
    for (const k of Object.keys(s.chats)) {
      const last = s.chats[k][s.chats[k].length - 1];
      if (!last || now - last.at > 7 * DAY) delete s.chats[k];
    }
  });
}

export function startHandoff(pageId: string, senderId: string, hours: number) {
  return mutateState((s) => {
    s.handoffs[thread(pageId, senderId)] = Date.now() + hours * 3_600_000;
  });
}

export function endHandoff(pageId: string, senderId: string) {
  return mutateState((s) => {
    delete s.handoffs[thread(pageId, senderId)];
  });
}

export async function inHandoff(pageId: string, senderId: string) {
  const until = (await readState()).handoffs[thread(pageId, senderId)];
  return Boolean(until && until > Date.now());
}
