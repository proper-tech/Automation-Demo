// Facebook Pages connected by agents, their chatbot settings, and the bot's working state.
// Stored in the database (tables fb_pages, bot_events, bot_messages, bot_handoffs, bot_clients; see lib/db.ts).
// Page tokens are encrypted at rest and never sent to the browser.
import { BotConfig, sanitizeConfig } from "./botConfig";
import { decrypt, encrypt } from "./crypto";
import { query, Row } from "./db";

export type PageRecord = {
  id: string;
  name: string;
  pictureUrl: string | null;
  agentIds: string[]; // agents who connected this Page; the first one pays for AI replies
  config: BotConfig;
  active: boolean;
  lastError: string | null;
};
export type PageWithToken = PageRecord & { token: string };

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

function toRecord(r: Row): PageRecord {
  const agentIds = parse(r.agent_ids);
  return {
    id: r.id,
    name: r.name,
    pictureUrl: r.picture_url ?? null,
    agentIds: Array.isArray(agentIds) ? agentIds : [],
    config: sanitizeConfig(parse(r.config)),
    active: Boolean(r.active),
    lastError: r.last_error ?? null,
  };
}

const withToken = (r: Row): PageWithToken => ({ ...toRecord(r), token: decrypt(r.token_enc) });
const asJson = (v: unknown) => JSON.stringify(v);

// ---- Pages ----------------------------------------------------------------------

// Called after "Connect Facebook": remember the Pages this agent granted, with fresh tokens.
// Existing settings and on/off state are kept.
export async function syncAgentPages(
  agentId: string,
  pages: { id: string; name: string; pictureUrl: string | null; token: string }[],
) {
  for (const p of pages) {
    await query(
      `INSERT INTO fb_pages (id, name, picture_url, token_enc, agent_ids) VALUES ($1, $2, $3, $4, $5::text::jsonb)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, picture_url = EXCLUDED.picture_url, token_enc = EXCLUDED.token_enc,
         last_error = NULL, updated_at = now(),
         agent_ids = CASE WHEN fb_pages.agent_ids @> EXCLUDED.agent_ids THEN fb_pages.agent_ids
                          ELSE fb_pages.agent_ids || EXCLUDED.agent_ids END`,
      [p.id, p.name, p.pictureUrl, encrypt(p.token), asJson([agentId])],
    );
  }
}

export async function listPages(agentId: string): Promise<PageRecord[]> {
  const rows = await query(`SELECT * FROM fb_pages WHERE agent_ids @> $1::text::jsonb ORDER BY name`, [asJson([agentId])]);
  return rows.map(toRecord);
}

// Every per-Page API goes through this: an agent can only reach Pages they connected.
export async function getPageForAgent(agentId: string, pageId: string): Promise<PageWithToken | null> {
  const rows = await query(`SELECT * FROM fb_pages WHERE id = $1 AND agent_ids @> $2::text::jsonb`, [
    pageId,
    asJson([agentId]),
  ]);
  return rows[0] ? withToken(rows[0]) : null;
}

// Used by the webhook (no agent involved).
export async function getPageById(pageId: string): Promise<PageWithToken | null> {
  const rows = await query(`SELECT * FROM fb_pages WHERE id = $1`, [pageId]);
  return rows[0] ? withToken(rows[0]) : null;
}

export async function saveConfig(pageId: string, config: BotConfig) {
  await query(`UPDATE fb_pages SET config = $2::text::jsonb, last_error = NULL, updated_at = now() WHERE id = $1`, [pageId, asJson(config)]);
}

export async function setActive(pageId: string, active: boolean) {
  await query(`UPDATE fb_pages SET active = $2, last_error = NULL, updated_at = now() WHERE id = $1`, [pageId, active]);
}

export async function setLastError(pageId: string, message: string | null) {
  await query(`UPDATE fb_pages SET last_error = $2 WHERE id = $1`, [pageId, message ? message.slice(0, 500) : null]);
}

// Removes the agent's link to a Page; deletes the Page and its chat data when nobody else uses it.
export async function removeMembership(agentId: string, pageId: string) {
  const rows = await query(
    `UPDATE fb_pages SET agent_ids = agent_ids - $2::text WHERE id = $1 RETURNING agent_ids`,
    [pageId, agentId],
  );
  if (!rows[0]) return false;
  const left = parse(rows[0].agent_ids);
  if (Array.isArray(left) && left.length > 0) return false;
  await query(`DELETE FROM bot_messages WHERE page_id = $1`, [pageId]);
  await query(`DELETE FROM bot_handoffs WHERE page_id = $1`, [pageId]);
  await query(`DELETE FROM bot_sources WHERE page_id = $1`, [pageId]);
  await query(`DELETE FROM bot_clients WHERE page_id = $1`, [pageId]); // the saved clients themselves stay
  await query(`DELETE FROM fb_pages WHERE id = $1`, [pageId]);
  return true;
}

// ---- Bot state ------------------------------------------------------------------

// True the first time an event id is seen. Facebook retries deliveries, so every event is deduplicated.
export async function firstTime(eventId: string) {
  const rows = await query(`INSERT INTO bot_events (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id`, [eventId]);
  if (Math.random() < 0.02) {
    await query(`DELETE FROM bot_events WHERE created_at < now() - interval '7 days'`);
  }
  return rows.length > 0;
}

// Last few turns from the past 24 hours.
export async function recentMessages(pageId: string, senderId: string, limit = 6) {
  const rows = await query(
    `SELECT role, content FROM bot_messages
     WHERE page_id = $1 AND sender_id = $2 AND NOT auto AND created_at > now() - interval '24 hours'
     ORDER BY id DESC LIMIT $3`,
    [pageId, senderId, limit],
  );
  return rows.reverse().map((r) => ({ role: r.role as "user" | "assistant", content: r.content as string }));
}

// auto: a ready-made answer, or none at all (reply is null). It is kept for the agent to read but is no AI history.
export async function addMessages(pageId: string, senderId: string, userText: string, reply: string | null, auto = false) {
  await query(
    `INSERT INTO bot_messages (page_id, sender_id, role, content, auto)
     SELECT $1, $2, x.role, x.content, $5::boolean FROM (VALUES (1, 'user', $3::text), (2, 'assistant', $4::text)) AS x (n, role, content)
     WHERE x.content IS NOT NULL ORDER BY x.n`,
    [pageId, senderId, userText, reply, auto],
  );
  // Conversation history is kept for 30 days, for everyone (lib/db.ts also cleans up at start).
  await query(`DELETE FROM bot_messages WHERE created_at < now() - interval '30 days'`);
}

export async function startHandoff(pageId: string, senderId: string, hours: number, byAgent = false) {
  await query(
    `INSERT INTO bot_handoffs (page_id, sender_id, until, by_agent)
     VALUES ($1, $2, now() + ($3::text || ' hours')::interval, $4::boolean)
     ON CONFLICT (page_id, sender_id) DO UPDATE SET until = EXCLUDED.until, by_agent = EXCLUDED.by_agent`,
    [pageId, senderId, String(hours), byAgent],
  );
}

export async function endHandoff(pageId: string, senderId: string) {
  await query(`DELETE FROM bot_handoffs WHERE page_id = $1 AND sender_id = $2`, [pageId, senderId]);
}

// Chats where the bot is silent now, the newest first.
export async function listHandoffs(pageId: string, limit = 50): Promise<{ senderId: string; until: string }[]> {
  const rows = await query(
    `SELECT sender_id, until FROM bot_handoffs WHERE page_id = $1 AND until > now() ORDER BY until DESC LIMIT $2`,
    [pageId, limit],
  );
  return rows.map((r) => ({ senderId: r.sender_id, until: new Date(r.until).toISOString() }));
}

export async function inHandoff(pageId: string, senderId: string) {
  const rows = await query(`SELECT 1 FROM bot_handoffs WHERE page_id = $1 AND sender_id = $2 AND until > now()`, [
    pageId,
    senderId,
  ]);
  return rows.length > 0;
}
