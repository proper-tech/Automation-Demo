// Moves the earlier JSON documents (table "collections": agents.json, listings.json, ...) into real tables.
// Everything happens in one transaction: either all of it is moved or nothing is.
// "collections" itself is not changed, so it stays as a backup.
import type { Db } from "./db";

const NAME = "collections_to_tables_v2";

// The rows of one old document. $1 is null on the first run. Later runs take only what was created after the
// last one, in case an older version of the app was still running against this database.
// Listings and clients the new tables already have are looked at again too: a later edit by the older version wins.
const rows = (file: string, time: string, known = "") => `
  FROM (SELECT CASE WHEN jsonb_typeof(data) = 'string' THEN (data #>> '{}')::jsonb ELSE data END AS doc
        FROM collections WHERE name = '${file}') d,
       LATERAL jsonb_array_elements(d.doc) r
  WHERE ($1::timestamptz IS NULL OR (NULLIF(r->>'${time}', ''))::timestamptz > $1::timestamptz
    ${known && `OR EXISTS (SELECT 1 FROM ${known} k WHERE k.id = r->>'id')`})`;

const text = (k: string, or = "") => `COALESCE(r->>'${k}', '${or}')`;
const number = (k: string) => `(NULLIF(r->>'${k}', ''))::numeric`;
const time = (k: string) => `(NULLIF(r->>'${k}', ''))::timestamptz`;
const point = (k: string) => `CASE WHEN jsonb_typeof(r->'${k}') = 'object' THEN r->'${k}' END`;
const newer = (table: string, columns: string) => `ON CONFLICT (id) DO UPDATE SET ${columns.split(/,\s*/).map((c) => `${c} = EXCLUDED.${c}`).join(", ")}
  WHERE EXCLUDED.updated_at >= ${table}.updated_at`;
const list = (k: string) => `CASE WHEN jsonb_typeof(r->'${k}') = 'array' THEN r->'${k}' ELSE '[]'::jsonb END`;
// The id if that row exists, otherwise empty: old documents could point at things that were deleted.
const ref = (table: string, k: string) => `(SELECT t.id FROM ${table} t WHERE t.id = r->>'${k}')`;
const owned = (k: string) => `AND EXISTS (SELECT 1 FROM agents a WHERE a.id = r->>'${k}')`;

// Order matters: a row must exist before others point at it.
const LISTING_COLUMNS = `title, deal_type, property_type, status, price, currency, district, address, location,
  area_sqm, rooms, bathrooms, floor, year_built, description, features, images, agent_name, agent_phone, page_post_url,
  sold_price, commission_pct, posted_at, sold_at, updated_at`;
const CLIENT_COLUMNS = `name, phone, need, stage, property_type, budget, district, rooms, source, next_follow_up, updated_at`;
const STEPS: [table: string, sql: string, onConflict?: string][] = [
  ["agents", `INSERT INTO agents (id, name, email, role, phone, agency, password_hash, created_at)
    SELECT r->>'id', ${text("name")}, lower(r->>'email'), CASE WHEN r->>'role' = 'admin' THEN 'admin' ELSE 'agent' END,
      ${text("phone")}, ${text("agency")}, r->>'passwordHash', COALESCE(${time("createdAt")}, now())
    ${rows("agents.json", "createdAt")}`],
  ["sessions", `INSERT INTO sessions (token_hash, agent_id, expires_at)
    SELECT r->>'tokenHash', r->>'agentId', ${time("expiresAt")}
    ${rows("sessions.json", "createdAt")} ${owned("agentId")} AND ${time("expiresAt")} > now()`],
  ["access_links", `INSERT INTO access_links (token_hash, kind, email, agent_id, expires_at)
    SELECT r->>'tokenHash', r->>'kind', r->>'email', ${ref("agents", "agentId")}, ${time("expiresAt")}
    ${rows("access-links.json", "createdAt")} AND ${time("expiresAt")} > now()
      AND (r->>'kind' = 'invite' OR ${ref("agents", "agentId")} IS NOT NULL)`],
  ["listings", `INSERT INTO listings (id, owner_id, created_at, ${LISTING_COLUMNS})
    SELECT r->>'id', ${ref("agents", "ownerId")}, COALESCE(${time("createdAt")}, now()), ${text("title")}, ${text("dealType", "sale")}, ${text("propertyType", "apartment")},
      ${text("status", "draft")}, ${number("price")}, ${text("currency", "MNT")}, ${text("district")}, ${text("address")}, ${point("location")},
      ${number("areaSqm")}, ${number("rooms")}, ${number("bathrooms")}, ${text("floor")}, ${number("yearBuilt")},
      ${text("description")}, ${list("features")}, ${list("images")}, ${text("agentName")}, ${text("agentPhone")}, ${text("pagePostUrl")},
      ${number("soldPrice")}, ${number("commissionPct")}, ${time("postedAt")}, ${time("soldAt")},
      COALESCE(${time("updatedAt")}, ${time("createdAt")}, now())
    ${rows("listings.json", "createdAt", "listings")}`, newer("listings", LISTING_COLUMNS)],
  ["clients", `INSERT INTO clients (id, owner_id, created_at, ${CLIENT_COLUMNS})
    SELECT r->>'id', r->>'ownerId', COALESCE(${time("createdAt")}, now()), ${text("name")}, ${text("phone")}, ${text("need", "buy")}, ${text("stage", "new")},
      ${text("propertyType")}, ${number("budget")}, ${text("district")}, ${number("rooms")}, ${text("source")},
      ${time("nextFollowUp")}, COALESCE(${time("updatedAt")}, ${time("createdAt")}, now())
    ${rows("clients.json", "createdAt", "clients")} ${owned("ownerId")}`, newer("clients", CLIENT_COLUMNS)],
  // Notes the client does not have yet, so a later run can't add the same one twice.
  ["client_notes", `INSERT INTO client_notes (client_id, at, text)
    SELECT r->>'id', COALESCE((NULLIF(n.note->>'at', ''))::timestamptz, now()), COALESCE(n.note->>'text', '')
    FROM (SELECT CASE WHEN jsonb_typeof(data) = 'string' THEN (data #>> '{}')::jsonb ELSE data END AS doc
          FROM collections WHERE name = 'clients.json') d,
         LATERAL jsonb_array_elements(d.doc) r,
         LATERAL jsonb_array_elements(${list("notes")}) WITH ORDINALITY AS n(note, pos)
    WHERE ($1::timestamptz IS NULL OR (NULLIF(n.note->>'at', ''))::timestamptz > $1::timestamptz)
      AND EXISTS (SELECT 1 FROM clients c WHERE c.id = r->>'id')
      AND NOT EXISTS (SELECT 1 FROM client_notes x WHERE x.client_id = r->>'id'
        AND x.text = COALESCE(n.note->>'text', '') AND x.at = (NULLIF(n.note->>'at', ''))::timestamptz)
    ORDER BY r->>'id', n.pos`],
  ["viewings", `INSERT INTO viewings (id, owner_id, listing_id, client_id, at, status, note, feedback, created_at)
    SELECT r->>'id', r->>'ownerId', ${ref("listings", "listingId")}, ${ref("clients", "clientId")}, ${time("at")},
      ${text("status", "scheduled")}, ${text("note")}, ${text("feedback")}, COALESCE(${time("createdAt")}, now())
    ${rows("viewings.json", "createdAt")} ${owned("ownerId")}`],
  ["groups", `INSERT INTO groups (id, owner_id, name, url, created_at)
    SELECT r->>'id', r->>'ownerId', ${text("name")}, ${text("url")}, COALESCE(${time("createdAt")}, now())
    ${rows("groups.json", "createdAt")} ${owned("ownerId")}`],
  ["shares", `INSERT INTO shares (id, agent_id, listing_id, group_id, group_name, post_url, shared_at)
    SELECT r->>'id', r->>'agentId', ${ref("listings", "listingId")}, ${ref("groups", "groupId")}, ${text("groupName")},
      ${text("postUrl")}, COALESCE(${time("sharedAt")}, now())
    ${rows("shares.json", "sharedAt")} ${owned("agentId")}`],
  ["comparables", `INSERT INTO comparables (id, agent_id, listing_id, place, price, area_sqm, url, location, currency, deal_type, added_at)
    SELECT r->>'id', r->>'agentId', r->>'listingId', ${text("place")}, ${number("price")}, ${number("areaSqm")}, ${text("url")},
      ${point("location")}, ${text("currency", "MNT")}, ${text("dealType", "sale")}, COALESCE(${time("addedAt")}, now())
    ${rows("comparables.json", "addedAt")} ${owned("agentId")} AND ${ref("listings", "listingId")} IS NOT NULL`],
  ["tasks", `INSERT INTO tasks (id, owner_id, text, due, done_at, created_at)
    SELECT r->>'id', r->>'ownerId', ${text("text")}, (NULLIF(r->>'due', ''))::date, ${time("doneAt")}, COALESCE(${time("createdAt")}, now())
    ${rows("tasks.json", "createdAt")} ${owned("ownerId")}`],
  // Goals carry no time of their own: a month that is already here is left as it is.
  ["goals", `INSERT INTO goals (owner_id, month, commission, deals, listings)
    SELECT r->>'ownerId', r->>'month', ${number("commission")}, ${number("deals")}::integer, ${number("listings")}::integer
    ${rows("goals.json", "createdAt").replace("$1::timestamptz IS NULL", "$1::timestamptz IS NULL OR true")} ${owned("ownerId")}`],
  ["usage", `INSERT INTO usage (id, agent_id, at, feature, model, input_tokens, output_tokens, cost_usd, credits, cache_hit, listing_id)
    SELECT r->>'id', r->>'agentId', COALESCE(${time("at")}, now()), ${text("feature")}, ${text("model")},
      COALESCE(${number("inputTokens")}, 0)::integer, COALESCE(${number("outputTokens")}, 0)::integer,
      COALESCE(${number("costUsd")}, 0), COALESCE(${number("credits")}, 0)::integer,
      COALESCE((r->>'cacheHit')::boolean, false), NULLIF(r->>'listingId', '')
    ${rows("usage.json", "at")} ${owned("agentId")}`],
];

export async function moveCollections(db: Db) {
  const moved = await db.tx(async (q) => {
    await q(`SELECT pg_advisory_xact_lock(724002)`); // instances that start together take turns
    const last = (await q(`SELECT applied_at FROM migrations WHERE name = $1`, [NAME]))[0]?.applied_at ?? null;
    const since = last ? new Date(last).toISOString() : null;
    const changed = await q(
      `SELECT 1 FROM collections WHERE $1::timestamptz IS NULL OR updated_at > $1::timestamptz LIMIT 1`, [since]);
    if (changed.length === 0) return null;

    const counts: Record<string, number> = {};
    for (const [table, sql, onConflict = "ON CONFLICT DO NOTHING"] of STEPS) {
      const added = await q(`${sql} ${onConflict} RETURNING 1`, [since]);
      if (added.length > 0) counts[table] = added.length;
    }
    await q(
      `INSERT INTO migrations (name, details) VALUES ($1, $2::text::jsonb)
       ON CONFLICT (name) DO UPDATE SET applied_at = now(), details = migrations.details || EXCLUDED.details`,
      [NAME, JSON.stringify({ [new Date().toISOString()]: counts })],
    );
    return counts;
  });
  if (moved) console.log(`[db] moved JSON collections into tables:`, moved);
}
