// AI usage ledger, monthly credit allowance and result cache.
// Follows the cost-control plan: 1 credit = $0.01 of provider cost, every AI call is
// checked against the balance before it runs and written to the ledger after it finishes,
// and identical requests are served from the cache for 0 credits.
import crypto from "crypto";
import { db } from "./db";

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

const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

export function creditsFor(costUsd: number) {
  return costUsd <= 0 ? 0 : Math.max(1, Math.ceil(costUsd / CREDIT_USD - 1e-9));
}

// Each agent has their own monthly allowance.
export async function getUsage(agentId: string) {
  const month = monthKey();
  const sql = db();
  const [thisMonth, recent] = await Promise.all([
    sql<UsageRow[]>`select * from ai_usage where agent_id = ${agentId} and at >= ${`${month}-01T00:00:00Z`}`,
    sql<UsageRow[]>`select * from ai_usage where agent_id = ${agentId} order by at desc limit 30`,
  ]);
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
    recent,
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

export async function recordUsage(row: Omit<UsageRow, "id" | "at">) {
  const full: UsageRow = { id: crypto.randomUUID(), at: new Date().toISOString(), ...row };
  await db()`insert into ai_usage ${db()(full)}`;
  return full;
}

// ---- Result cache -------------------------------------------------------------

export function cacheKey(parts: unknown) {
  return crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const [row] = await db()<{ value: T }[]>`select value from ai_cache where key = ${key}`;
  return row?.value ?? null;
}

export async function cacheSet(key: string, value: unknown) {
  const sql = db();
  await sql`
    insert into ai_cache (key, value) values (${key}, ${sql.json(value as never)})
    on conflict (key) do update set value = excluded.value, created_at = now()`;
}
