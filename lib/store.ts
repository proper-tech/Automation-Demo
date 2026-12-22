// Small document store: each collection (agents.json, listings.json, ...) is one JSON document
// kept in the database (see lib/db.ts). The names keep their ".json" suffix from the earlier file store.
// Updates are read-modify-write under a lock, so concurrent requests - also across several
// server instances - cannot overwrite each other.
import { getDb, query } from "./db";

let queue: Promise<unknown> = Promise.resolve();
// Serialise work inside this process.
export function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  const rows = await query(`SELECT data FROM collections WHERE name = $1`, [name]);
  if (!rows[0]) return fallback;
  const data = rows[0].data;
  return (typeof data === "string" ? JSON.parse(data) : data) as T;
}

const UPSERT = `INSERT INTO collections (name, data) VALUES ($1, $2::text::jsonb)
  ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;

export async function writeJson(name: string, value: unknown) {
  await query(UPSERT, [name, JSON.stringify(value)]);
}

// Read-modify-write one document. fn changes the document in place and may return a result.
export async function mutate<T, R>(name: string, fallback: T, fn: (doc: T) => R | Promise<R>): Promise<R> {
  const db = await getDb();
  if (db.kind === "pglite") {
    // Embedded database: one process, so an in-process lock is enough.
    return locked(async () => {
      const doc = await readJson<T>(name, fallback);
      const result = await fn(doc);
      await writeJson(name, doc);
      return result;
    });
  }
  // Postgres: lock the row for the duration, so other server instances wait their turn.
  return db.tx(async (q) => {
    await q(`INSERT INTO collections (name, data) VALUES ($1, $2::text::jsonb) ON CONFLICT (name) DO NOTHING`, [
      name,
      JSON.stringify(fallback),
    ]);
    const rows = await q(`SELECT data FROM collections WHERE name = $1 FOR UPDATE`, [name]);
    const raw = rows[0].data;
    const doc = (typeof raw === "string" ? JSON.parse(raw) : raw) as T;
    const result = await fn(doc);
    await q(`UPDATE collections SET data = $2::text::jsonb, updated_at = now() WHERE name = $1`, [name, JSON.stringify(doc)]);
    return result;
  });
}

// Read-modify-write a list collection.
export function update<T, R>(name: string, fn: (rows: T[]) => R | Promise<R>): Promise<R> {
  return mutate<T[], R>(name, [], fn);
}

export const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[\s,']/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function pick<T extends readonly string[]>(v: unknown, options: T, fallback: T[number]): T[number] {
  return options.includes(v as string) ? (v as T[number]) : fallback;
}
export function isoOrNull(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
