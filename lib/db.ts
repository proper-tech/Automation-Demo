// Database access. Postgres when DATABASE_URL is set (Neon, Supabase, your own server);
// otherwise an embedded Postgres (PGlite) stored in ./data/pglite for local development.
// Tables are created on first use, and old data/*.json files are imported once.
import { promises as fs } from "fs";
import path from "path";
import { moveCollections } from "./migrate";

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

export type Db = {
  kind: "postgres" | "pglite";
  query: Query;
  // Runs fn inside one transaction; use the query function it is given.
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>;
  // Runs several statements at once, without parameters.
  exec(sql: string): Promise<unknown>;
};

// Every server start runs this. The lock makes instances that start together take turns.
const SCHEMA = `
SELECT pg_advisory_xact_lock(724001);
-- What has been moved or changed once (see lib/migrate.ts).
CREATE TABLE IF NOT EXISTS migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now(),
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE IF NOT EXISTS agents (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'agent' CHECK (role IN ('admin', 'broker', 'agent')),
  phone text NOT NULL DEFAULT '',
  agency text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Offices. An agent belongs to one branch or none; a broker sees the results of their own branch.
CREATE TABLE IF NOT EXISTS branches (
  id text PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS branches_name ON branches (lower(name));
ALTER TABLE agents ADD COLUMN IF NOT EXISTS branch_id text REFERENCES branches (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS agents_branch ON agents (branch_id);
-- Databases made before brokers existed only allow admin and agent.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'agents'::regclass AND conname = 'agents_role_check' AND pg_get_constraintdef(oid) LIKE '%broker%'
  ) THEN
    ALTER TABLE agents DROP CONSTRAINT IF EXISTS agents_role_check;
    ALTER TABLE agents ADD CONSTRAINT agents_role_check CHECK (role IN ('admin', 'broker', 'agent'));
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  agent_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_agent ON sessions (agent_id);
-- Invite and password-reset links. agent_id is empty for invites: that account does not exist yet.
CREATE TABLE IF NOT EXISTS access_links (
  token_hash text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('invite', 'reset')),
  email text NOT NULL,
  agent_id text REFERENCES agents (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
-- owner_id is empty only for listings made before accounts existed.
CREATE TABLE IF NOT EXISTS listings (
  id text PRIMARY KEY,
  owner_id text REFERENCES agents (id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  deal_type text NOT NULL DEFAULT 'sale',
  property_type text NOT NULL DEFAULT 'apartment',
  status text NOT NULL DEFAULT 'draft',
  price numeric,
  currency text NOT NULL DEFAULT 'MNT',
  district text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  area_sqm numeric,
  rooms numeric,
  bathrooms numeric,
  floor text NOT NULL DEFAULT '',
  year_built numeric,
  description text NOT NULL DEFAULT '',
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  agent_name text NOT NULL DEFAULT '',
  agent_phone text NOT NULL DEFAULT '',
  sold_price numeric,
  commission_pct numeric,
  posted_at timestamptz,
  sold_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Added later: the point on the map, and the listing's post on the office Facebook Page.
ALTER TABLE listings ADD COLUMN IF NOT EXISTS location jsonb;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS page_post_url text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS listings_owner ON listings (owner_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS clients (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  need text NOT NULL DEFAULT 'buy',
  stage text NOT NULL DEFAULT 'new',
  property_type text NOT NULL DEFAULT '',
  budget numeric,
  district text NOT NULL DEFAULT '',
  rooms numeric,
  source text NOT NULL DEFAULT '',
  next_follow_up timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clients_owner ON clients (owner_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS client_notes (
  id bigserial PRIMARY KEY,
  client_id text NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  text text NOT NULL
);
CREATE INDEX IF NOT EXISTS client_notes_client ON client_notes (client_id, id);
-- A viewing stays in the agent's history when its listing or client is deleted.
CREATE TABLE IF NOT EXISTS viewings (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  listing_id text REFERENCES listings (id) ON DELETE SET NULL,
  client_id text REFERENCES clients (id) ON DELETE SET NULL,
  at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled',
  note text NOT NULL DEFAULT '',
  feedback text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS viewings_owner ON viewings (owner_id, at);
CREATE INDEX IF NOT EXISTS viewings_listing ON viewings (listing_id);
CREATE INDEX IF NOT EXISTS viewings_client ON viewings (client_id);
-- Facebook groups an agent shares into, and each share with its post link.
CREATE TABLE IF NOT EXISTS groups (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS groups_owner_url ON groups (owner_id, lower(url));
CREATE TABLE IF NOT EXISTS shares (
  id text PRIMARY KEY,
  agent_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  listing_id text REFERENCES listings (id) ON DELETE SET NULL,
  group_id text REFERENCES groups (id) ON DELETE SET NULL,
  group_name text NOT NULL,
  post_url text NOT NULL DEFAULT '',
  shared_at timestamptz NOT NULL DEFAULT now()
);
-- The link is optional proof, so only real links have to be different.
ALTER TABLE shares DROP CONSTRAINT IF EXISTS shares_agent_id_post_url_key;
CREATE UNIQUE INDEX IF NOT EXISTS shares_agent_post ON shares (agent_id, post_url) WHERE post_url <> '';
CREATE INDEX IF NOT EXISTS shares_listing ON shares (listing_id);
CREATE INDEX IF NOT EXISTS shares_group ON shares (group_id);
-- Similar listings nearby that an agent typed in to compare prices with.
CREATE TABLE IF NOT EXISTS comparables (
  id text PRIMARY KEY,
  agent_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  listing_id text NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  place text NOT NULL,
  price numeric NOT NULL,
  area_sqm numeric NOT NULL,
  url text NOT NULL DEFAULT '',
  location jsonb,
  currency text NOT NULL,
  deal_type text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comparables_agent ON comparables (agent_id, listing_id);
CREATE UNIQUE INDEX IF NOT EXISTS comparables_url ON comparables (listing_id, url) WHERE url <> '';
-- To-do list. due is a calendar day with no time zone.
CREATE TABLE IF NOT EXISTS tasks (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  text text NOT NULL,
  due date,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_owner ON tasks (owner_id);
-- Monthly goals. month is "YYYY-MM"; empty numbers mean no goal.
CREATE TABLE IF NOT EXISTS goals (
  owner_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  month text NOT NULL,
  commission numeric,
  deals integer,
  listings integer,
  PRIMARY KEY (owner_id, month)
);
-- The last copy of the official district prices (lib/districtPrices.ts): a single row.
CREATE TABLE IF NOT EXISTS district_prices (
  id integer PRIMARY KEY CHECK (id = 1),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One row per AI call. listing_id is only a note of what it was for.
CREATE TABLE IF NOT EXISTS usage (
  id text PRIMARY KEY,
  agent_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  feature text NOT NULL,
  model text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  cost_usd numeric NOT NULL DEFAULT 0,
  credits integer NOT NULL DEFAULT 0,
  cache_hit boolean NOT NULL DEFAULT false,
  listing_id text
);
CREATE INDEX IF NOT EXISTS usage_agent ON usage (agent_id, at DESC);
CREATE TABLE IF NOT EXISTS ai_cache (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- The earlier storage: one JSON document per kind of data. Nothing uses it any more except lib/migrate.ts,
-- which copied it into the tables above. Kept as a backup; safe to drop once the new tables look right.
CREATE TABLE IF NOT EXISTS collections (
  name text PRIMARY KEY,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Listing photos.
CREATE TABLE IF NOT EXISTS uploads (
  name text PRIMARY KEY,
  content_type text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Facebook Pages connected for the chatbot (tokens encrypted).
CREATE TABLE IF NOT EXISTS fb_pages (
  id text PRIMARY KEY,
  name text NOT NULL,
  picture_url text,
  token_enc text NOT NULL,
  agent_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT false,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Chatbot working state.
CREATE TABLE IF NOT EXISTS bot_events (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bot_messages (
  id bigserial PRIMARY KEY,
  page_id text NOT NULL,
  sender_id text NOT NULL,
  role text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bot_messages_thread ON bot_messages (page_id, sender_id, id);
-- Text of the documents attached to a Page's chatbot.
CREATE TABLE IF NOT EXISTS bot_sources (
  id text PRIMARY KEY,
  page_id text NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  url text,
  content text NOT NULL,
  chars integer NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bot_sources_page ON bot_sources (page_id);
-- AI API keys agents bring themselves (encrypted).
CREATE TABLE IF NOT EXISTS ai_keys (
  agent_id text NOT NULL,
  provider text NOT NULL,
  key_enc text NOT NULL,
  last4 text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_id, provider)
);
-- Opens of each listing's public link, one number per day.
CREATE TABLE IF NOT EXISTS link_opens (
  listing_id text NOT NULL,
  day date NOT NULL,
  opens integer NOT NULL,
  PRIMARY KEY (listing_id, day)
);
-- Which client a person writing to a Page was saved as. client_id is empty when the agent deleted the client.
CREATE TABLE IF NOT EXISTS bot_clients (
  page_id text NOT NULL,
  sender_id text NOT NULL,
  owner_id text NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
  client_id text REFERENCES clients (id) ON DELETE SET NULL,
  note_id bigint REFERENCES client_notes (id) ON DELETE SET NULL,
  last_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (page_id, sender_id, owner_id)
);
-- What the chatbot itself wrote in the client's "looking for" fields. A field the agent changed no longer matches it.
ALTER TABLE bot_clients ADD COLUMN IF NOT EXISTS filled jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE IF NOT EXISTS bot_handoffs (
  page_id text NOT NULL,
  sender_id text NOT NULL,
  until timestamptz NOT NULL,
  PRIMARY KEY (page_id, sender_id)
);
-- true: the agent took the chat over. false: the person asked for the agent and is waiting.
ALTER TABLE bot_handoffs ADD COLUMN IF NOT EXISTS by_agent boolean NOT NULL DEFAULT false;
-- Ready-made answers (menu buttons, greeting). Shown in the chat view, never sent to the AI as history.
ALTER TABLE bot_messages ADD COLUMN IF NOT EXISTS auto boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS bot_messages_day ON bot_messages (page_id, created_at);
-- The KPI score has five targets (lib/kpi.ts); the first three were here already.
ALTER TABLE goals ADD COLUMN IF NOT EXISTS viewings integer;
ALTER TABLE goals ADD COLUMN IF NOT EXISTS shares integer;
-- The queue that posts listings to the agent's own Page (lib/autopost.ts). sent_at is set while it is unknown
-- whether Facebook made the post.
CREATE TABLE IF NOT EXISTS page_posts (
  listing_id text PRIMARY KEY REFERENCES listings (id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'posting', 'posted', 'blocked', 'cancelled')),
  reason text NOT NULL DEFAULT '',
  error text NOT NULL DEFAULT '',
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  claim text,
  claimed_at timestamptz,
  page_id text,
  message text,
  sent_at timestamptz,
  post_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS page_posts_due ON page_posts (next_try_at) WHERE state IN ('pending', 'posting');
-- Which connected Page listings go to. Empty: the only one there is.
ALTER TABLE agents ADD COLUMN IF NOT EXISTS autopost_page_id text;
`;

const DATA_DIR = path.join(process.cwd(), "data");
const IMPORT_MARK = "_imported_from_files";
const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

// One-time move of the old file store (data/*.json, data/uploads/) into the database.
// Runs only when the database is empty and the files exist; the files are left in place.
async function importOldFiles(db: Db) {
  if ((await db.query(`SELECT 1 FROM collections UNION ALL SELECT 1 FROM agents LIMIT 1`)).length > 0) return;
  let names: string[];
  try {
    names = await fs.readdir(DATA_DIR);
  } catch {
    return; // no old data (for example on a fresh deployment)
  }
  const jsonFiles = names.filter((n) => n.endsWith(".json"));
  if (jsonFiles.length === 0) return;

  let collections = 0;
  let pages = 0;
  let photos = 0;
  for (const file of jsonFiles) {
    let value: unknown;
    try {
      value = JSON.parse(await fs.readFile(path.join(DATA_DIR, file), "utf8"));
    } catch {
      continue;
    }
    if (file === "fb-bot-state.json") continue; // short-lived chat state: not worth carrying over
    if (file === "fb-pages.json") {
      for (const p of Array.isArray(value) ? value : []) {
        if (!p?.id || !p?.tokenEnc) continue;
        await db.query(
          `INSERT INTO fb_pages (id, name, picture_url, token_enc, agent_ids, config, active, last_error)
           VALUES ($1, $2, $3, $4, $5::text::jsonb, $6::text::jsonb, $7, $8) ON CONFLICT (id) DO NOTHING`,
          [String(p.id), String(p.name ?? ""), p.pictureUrl ?? null, String(p.tokenEnc), JSON.stringify(p.agentIds ?? []),
           JSON.stringify(p.config ?? {}), Boolean(p.active), p.lastError ?? null],
        );
        pages++;
      }
      continue;
    }
    await db.query(`INSERT INTO collections (name, data) VALUES ($1, $2::text::jsonb) ON CONFLICT (name) DO NOTHING`, [
      file,
      JSON.stringify(value),
    ]);
    collections++;
  }
  try {
    for (const name of await fs.readdir(path.join(DATA_DIR, "uploads"))) {
      const type = CONTENT_TYPES[name.split(".").pop() ?? ""];
      if (!type) continue;
      const data = await fs.readFile(path.join(DATA_DIR, "uploads", name));
      await db.query(`INSERT INTO uploads (name, content_type, data) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING`, [
        name,
        type,
        data,
      ]);
      photos++;
    }
  } catch {
    /* no uploads folder */
  }
  await db.query(`INSERT INTO collections (name, data) VALUES ($1, $2::text::jsonb) ON CONFLICT (name) DO NOTHING`, [
    IMPORT_MARK,
    JSON.stringify({ at: new Date().toISOString(), collections, pages, photos }),
  ]);
  console.log(`[db] imported old data/ files: ${collections} collections, ${pages} Facebook pages, ${photos} photos`);
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const postgres = (await import("postgres")).default;
    // prepare:false keeps this compatible with connection poolers (Neon, Supabase, PgBouncer).
    // Hosted Postgres (Neon, Supabase) needs TLS. postgres.js does not always turn
    // SSL on from the URL's sslmode, so set it explicitly when the URL asks for it.
    const wantSsl = /[?&]sslmode=(require|prefer|verify-ca|verify-full)/.test(url) || /\.neon\.tech|\.supabase\./.test(url);
    const sql = postgres(url, { max: 5, prepare: false, onnotice: () => {}, ...(wantSsl ? { ssl: "require" as const } : {}) });
    return {
      kind: "postgres",
      exec: (text) => sql.unsafe(text),
      query: async (text, params = []) => (await sql.unsafe(text, params as never[])) as unknown as Row[],
      tx: async <T>(fn: (q: Query) => Promise<T>): Promise<T> => {
        const result = await sql.begin((t) =>
          fn(async (text, params = []) => (await t.unsafe(text, params as never[])) as unknown as Row[]),
        );
        return result as unknown as T;
      },
    };
  } else {
    if (process.env.VERCEL) {
      throw new Error("DATABASE_URL тохируулаагүй байна. Байршуулсан апп-д Postgres заавал хэрэгтэй.");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR || path.join(DATA_DIR, "pglite");
    await fs.mkdir(dir, { recursive: true });
    const pg = new PGlite(dir);
    return {
      kind: "pglite",
      exec: (text) => pg.exec(text),
      query: async (text, params = []) => (await pg.query(text, params as never[])).rows as Row[],
      tx: async <T>(fn: (q: Query) => Promise<T>): Promise<T> => {
        const result = await pg.transaction((t) =>
          fn(async (text, params = []) => (await t.query(text, params as never[])).rows as Row[]),
        );
        return result as unknown as T;
      },
    };
  }
}

// Creates missing tables and moves older data into them. Safe to run again.
async function prepare(db: Db) {
  await db.exec(SCHEMA);
  await importOldFiles(db);
  await moveCollections(db);
  // When link opens began to be counted: kept from the earlier storage, otherwise now.
  await db.query(
    `INSERT INTO migrations (name, applied_at)
     SELECT 'link_opens_since', COALESCE((SELECT (data #>> '{}')::timestamptz FROM collections WHERE name = '_link_opens_since'), now())
     ON CONFLICT (name) DO NOTHING`,
  );
  // Retention promised in /privacy: runs at every server start, and again as the bot works (lib/fbPages.ts).
  await db.query(`DELETE FROM bot_messages WHERE created_at < now() - interval '30 days'`);
  await db.query(`DELETE FROM bot_events WHERE created_at < now() - interval '7 days'`);
  await db.query(`DELETE FROM bot_handoffs WHERE until < now()`);
  return db;
}

// One connection pool per server process (survives hot reloads in development).
// The tables are prepared again when SCHEMA changes: after a git pull, a running "npm run dev" keeps its
// connection but needs the new tables.
const holder = globalThis as unknown as { __agentProDbState?: { conn: Promise<Db>; schema?: string; ready?: Promise<Db> } };

export function getDb(): Promise<Db> {
  const state = (holder.__agentProDbState ??= { conn: connect() });
  if (!state.ready || state.schema !== SCHEMA) {
    state.schema = SCHEMA;
    const ready: Promise<Db> = state.conn.then(prepare).catch((err) => {
      if (holder.__agentProDbState?.ready === ready) holder.__agentProDbState = undefined; // try again on the next request
      throw err;
    });
    state.ready = ready;
  }
  return state.ready;
}

export async function query(text: string, params: unknown[] = []) {
  return (await getDb()).query(text, params);
}

export const usingLocalDb = () => !process.env.DATABASE_URL?.trim();

export async function tx<T>(fn: (q: Query) => Promise<T>) {
  return (await getDb()).tx(fn);
}

// ---- Rows <-> objects ------------------------------------------------------------
// Columns are snake_case, the app's objects are camelCase: owner_id <-> ownerId.

// The drivers return "numeric" columns as text, because Postgres numbers can be longer than JavaScript's.
const NUMERIC = new Set(["price", "area_sqm", "rooms", "bathrooms", "year_built", "sold_price", "commission_pct", "budget", "cost_usd", "commission"]);
const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (k: string) => k.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());

export function toObject<T>(row: Row): T {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    out[camel(k)] = v instanceof Date ? v.toISOString() : v !== null && NUMERIC.has(k) ? Number(v) : v;
  }
  return out as T;
}

// Lists and objects go into jsonb columns; everything else is sent as it is.
const isJson = (v: unknown) => typeof v === "object" && v !== null && !(v instanceof Date);
const placeholder = (v: unknown, n: number) => (isJson(v) ? `$${n}::text::jsonb` : `$${n}`);
const param = (v: unknown) => (isJson(v) ? JSON.stringify(v) : v);

// Table and field names must come from our own code, never from a request: they become part of the SQL.
export async function insert(q: Query, table: string, values: Row, onConflict = ""): Promise<Row | null> {
  const keys = Object.keys(values);
  const rows = await q(
    `INSERT INTO ${table} (${keys.map(snake).join(", ")})
     VALUES (${keys.map((k, i) => placeholder(values[k], i + 1)).join(", ")}) ${onConflict} RETURNING *`,
    keys.map((k) => param(values[k])),
  );
  return rows[0] ?? null;
}

// Changes the one row that matches every field of `where`. Returns it, or null when there is none.
export async function patch(q: Query, table: string, where: Row, values: Row): Promise<Row | null> {
  const keys = Object.keys(values);
  const conds = Object.keys(where);
  const filter = conds.map((k, i) => `${snake(k)} = $${keys.length + i + 1}`).join(" AND ");
  const args = [...keys.map((k) => param(values[k])), ...conds.map((k) => where[k])];
  const sql = keys.length > 0
    ? `UPDATE ${table} SET ${keys.map((k, i) => `${snake(k)} = ${placeholder(values[k], i + 1)}`).join(", ")} WHERE ${filter} RETURNING *`
    : `SELECT * FROM ${table} WHERE ${filter}`;
  return (await q(sql, args))[0] ?? null;
}
