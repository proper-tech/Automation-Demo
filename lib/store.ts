// Tiny JSON-file collections under data/ (git-ignored). Good enough for a demo on one server;
// swap for a database (Postgres) before running several servers or serverless.
import { promises as fs } from "fs";
import path from "path";

export const DATA_DIR = path.join(process.cwd(), "data");

let queue: Promise<unknown> = Promise.resolve();
// Serialise every write in this process so concurrent requests don't clobber a file.
export function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(path.join(DATA_DIR, name), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}

export async function writeJson(name: string, value: unknown) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const file = path.join(DATA_DIR, name);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2));
  await fs.rename(tmp, file);
}

// Read-modify-write a collection under the lock.
export function update<T, R>(name: string, fn: (rows: T[]) => R | Promise<R>): Promise<R> {
  return locked(async () => {
    const rows = await readJson<T[]>(name, []);
    const result = await fn(rows);
    await writeJson(name, rows);
    return result;
  });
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
