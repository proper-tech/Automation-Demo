// Database access. Postgres when DATABASE_URL is set (Neon, Supabase, your own server);
// otherwise an embedded Postgres (PGlite) stored in ./data/pglite for local development.
// Tables are created on first use, and old data/*.json files are imported once.
import { promises as fs } from "fs";
import path from "path";

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

type Db = {
  kind: "postgres" | "pglite";
  query: Query;
  // Runs fn inside one transaction; use the query function it is given.
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>;
};

const SCHEMA = `
-- Agent accounts, sessions, listings, clients, viewings, AI usage: one JSON document per collection.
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
CREATE TABLE IF NOT EXISTS bot_handoffs (
  page_id text NOT NULL,
  sender_id text NOT NULL,
  until timestamptz NOT NULL,
  PRIMARY KEY (page_id, sender_id)
);
`;

const DATA_DIR = path.join(process.cwd(), "data");
const IMPORT_MARK = "_imported_from_files";
const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

// One-time move of the old file store (data/*.json, data/uploads/) into the database.
// Runs only when the database has no collections yet and the files exist; the files are left in place.
async function importOldFiles(db: Db) {
  if ((await db.query(`SELECT 1 FROM collections LIMIT 1`)).length > 0) return;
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

async function create(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();
  let db: Db;
  if (url) {
    const postgres = (await import("postgres")).default;
    // prepare:false keeps this compatible with connection poolers (Neon, Supabase, PgBouncer).
    // Hosted Postgres (Neon, Supabase) needs TLS. postgres.js does not always turn
    // SSL on from the URL's sslmode, so set it explicitly when the URL asks for it.
    const wantSsl = /[?&]sslmode=(require|prefer|verify-ca|verify-full)/.test(url) || /\.neon\.tech|\.supabase\./.test(url);
    const sql = postgres(url, { max: 5, prepare: false, onnotice: () => {}, ...(wantSsl ? { ssl: "require" as const } : {}) });
    db = {
      kind: "postgres",
      query: async (text, params = []) => (await sql.unsafe(text, params as never[])) as unknown as Row[],
      tx: async <T>(fn: (q: Query) => Promise<T>): Promise<T> => {
        const result = await sql.begin((t) =>
          fn(async (text, params = []) => (await t.unsafe(text, params as never[])) as unknown as Row[]),
        );
        return result as unknown as T;
      },
    };
    await sql.unsafe(SCHEMA);
  } else {
    if (process.env.VERCEL) {
      throw new Error("DATABASE_URL тохируулаагүй байна. Байршуулсан апп-д Postgres заавал хэрэгтэй.");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR || path.join(DATA_DIR, "pglite");
    await fs.mkdir(dir, { recursive: true });
    const pg = new PGlite(dir);
    db = {
      kind: "pglite",
      query: async (text, params = []) => (await pg.query(text, params as never[])).rows as Row[],
      tx: async <T>(fn: (q: Query) => Promise<T>): Promise<T> => {
        const result = await pg.transaction((t) =>
          fn(async (text, params = []) => (await t.query(text, params as never[])).rows as Row[]),
        );
        return result as unknown as T;
      },
    };
    await pg.exec(SCHEMA);
  }
  await importOldFiles(db);
  // When link opens began to be counted. After the import, which only runs while collections is empty.
  await db.query(`INSERT INTO collections (name, data) VALUES ('_link_opens_since', $1::text::jsonb) ON CONFLICT (name) DO NOTHING`, [
    JSON.stringify(new Date().toISOString()),
  ]);
  // Retention promised in /privacy: runs at every server start, and again as the bot works (lib/fbPages.ts).
  await db.query(`DELETE FROM bot_messages WHERE created_at < now() - interval '30 days'`);
  await db.query(`DELETE FROM bot_events WHERE created_at < now() - interval '7 days'`);
  await db.query(`DELETE FROM bot_handoffs WHERE until < now()`);
  return db;
}

// One connection pool per server process (survives hot reloads in development).
const holder = globalThis as unknown as { __agentProDb?: Promise<Db> };

export function getDb() {
  if (!holder.__agentProDb) {
    holder.__agentProDb = create().catch((err) => {
      holder.__agentProDb = undefined;
      throw err;
    });
  }
  return holder.__agentProDb;
}

export async function query(text: string, params: unknown[] = []) {
  return (await getDb()).query(text, params);
}

export const usingLocalDb = () => !process.env.DATABASE_URL?.trim();
