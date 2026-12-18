// AI usage ledger, monthly credit allowance and result cache.
// Follows the cost-control plan: 1 credit = $0.01 of provider cost, every AI call is
// checked against the balance before it runs and written to the ledger after it finishes,
// and identical requests are served from the cache for 0 credits.
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

const DATA_DIR = path.join(process.cwd(), "data");
const LEDGER_FILE = path.join(DATA_DIR, "usage.json");
const CACHE_FILE = path.join(DATA_DIR, "ai-cache.json");

export const CREDIT_USD = 0.01;
export const MONTHLY_CREDITS = Number(process.env.AI_MONTHLY_CREDITS || 1000);
// Ask the agent to confirm anything above this many credits.
export const CONFIRM_ABOVE = 20;

export type Feature = "describe" | "enhance";

export const FEATURE_LABEL: Record<Feature, string> = {
  describe: "AI тайлбар бичих",
  enhance: "Зураг сайжруулах",
};

export type UsageRow = {
  id: string;
  agentId: string;
  at: string;
  feature: Feature;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  credits: number;
  cacheHit: boolean;
  listingId: string | null;
};

let queue: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}

async function writeJson(file: string, value: unknown) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2));
  await fs.rename(tmp, file);
}

const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

export function creditsFor(costUsd: number) {
  return costUsd <= 0 ? 0 : Math.max(1, Math.ceil(costUsd / CREDIT_USD - 1e-9));
}

// Each agent has their own monthly allowance.
export async function getUsage(agentId: string) {
  const rows = (await readJson<UsageRow[]>(LEDGER_FILE, [])).filter((r) => r.agentId === agentId);
  const month = monthKey();
  const thisMonth = rows.filter((r) => r.at.startsWith(month));
  const used = thisMonth.reduce((s, r) => s + r.credits, 0);
  const byFeature = Object.fromEntries(
    (Object.keys(FEATURE_LABEL) as Feature[]).map((f) => {
      const fr = thisMonth.filter((r) => r.feature === f);
      return [f, { count: fr.length, credits: fr.reduce((s, r) => s + r.credits, 0) }];
    }),
  ) as Record<Feature, { count: number; credits: number }>;
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return {
    allowance: MONTHLY_CREDITS,
    used,
    remaining: Math.max(0, MONTHLY_CREDITS - used),
    daysLeft: Math.ceil((nextMonth.getTime() - now.getTime()) / 86_400_000),
    savedByCache: thisMonth.filter((r) => r.cacheHit).length,
    byFeature,
    recent: rows.slice(-30).reverse(),
  };
}

export class NoCreditsError extends Error {}

// Refuse a job before it runs if its estimate does not fit in what is left this month.
export async function assertCredits(agentId: string, estimate: number) {
  const { remaining } = await getUsage(agentId);
  if (estimate > remaining) {
    throw new NoCreditsError(
      `Энэ сарын кредит хүрэлцэхгүй байна (үлдсэн ${remaining}, шаардлагатай ≈${estimate}). Дараа сард шинэчлэгдэнэ.`,
    );
  }
}

export function recordUsage(row: Omit<UsageRow, "id" | "at">) {
  return locked(async () => {
    const rows = await readJson<UsageRow[]>(LEDGER_FILE, []);
    const full: UsageRow = { id: crypto.randomUUID(), at: new Date().toISOString(), ...row };
    rows.push(full);
    await writeJson(LEDGER_FILE, rows.slice(-5000));
    return full;
  });
}

// ---- Result cache -------------------------------------------------------------

export function cacheKey(parts: unknown) {
  return crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const cache = await readJson<Record<string, T>>(CACHE_FILE, {});
  return cache[key] ?? null;
}

export function cacheSet(key: string, value: unknown) {
  return locked(async () => {
    const cache = await readJson<Record<string, unknown>>(CACHE_FILE, {});
    cache[key] = value;
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - 2000))) delete cache[k];
    await writeJson(CACHE_FILE, cache);
  });
}

// Account deletion: drop this agent's AI usage rows.
export function deleteUsageOf(agentId: string) {
  return locked(async () => {
    const rows = await readJson<UsageRow[]>(LEDGER_FILE, []);
    await writeJson(LEDGER_FILE, rows.filter((r) => r.agentId !== agentId));
  });
}
