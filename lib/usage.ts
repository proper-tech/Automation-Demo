// AI usage ledger, monthly credit allowance and result cache.
// Follows the cost-control plan: 1 credit = $0.01 of provider cost, every AI call is
// checked against the balance before it runs and written to the ledger after it finishes,
// and identical requests are served from the cache for 0 credits.
import crypto from "crypto";
import { insert, query, toObject } from "./db";

export const CREDIT_USD = 0.01;
export const MONTHLY_CREDITS = Number(process.env.AI_MONTHLY_CREDITS || 1000);
// Ask the agent to confirm anything above this many credits.
export const CONFIRM_ABOVE = 20;

export type Feature = "describe" | "compare" | "enhance" | "chatbot" | "fill" | "message" | "help";

export const FEATURE_LABEL: Record<Feature, string> = {
  describe: "AI тайлбар бичих",
  compare: "Үнийн харьцуулалтыг тайлбарлах",
  enhance: "Зураг сайжруулах",
  chatbot: "Чатбот хариулт",
  fill: "Зар бөглөх",
  message: "Үйлчлүүлэгчид бичих мессеж",
  help: "Апп-ын тусламж",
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

export function creditsFor(costUsd: number) {
  return costUsd <= 0 ? 0 : Math.max(1, Math.ceil(costUsd / CREDIT_USD - 1e-9));
}

// Each agent has their own monthly allowance.
export async function getUsage(agentId: string) {
  const monthStart = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`;
  const [totals, recent] = await Promise.all([
    query(
      `SELECT feature, count(*)::int AS count, sum(credits)::int AS credits, (count(*) FILTER (WHERE cache_hit))::int AS cached
       FROM usage WHERE agent_id = $1 AND at >= $2 GROUP BY feature`,
      [agentId, monthStart],
    ),
    query(`SELECT * FROM usage WHERE agent_id = $1 ORDER BY at DESC LIMIT 30`, [agentId]),
  ]);
  const used = totals.reduce((s, r) => s + r.credits, 0);
  const byFeature = Object.fromEntries(
    (Object.keys(FEATURE_LABEL) as Feature[]).map((f) => {
      const t = totals.find((r) => r.feature === f);
      return [f, { count: t?.count ?? 0, credits: t?.credits ?? 0 }];
    }),
  ) as Record<Feature, { count: number; credits: number }>;
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return {
    allowance: MONTHLY_CREDITS,
    used,
    remaining: Math.max(0, MONTHLY_CREDITS - used),
    daysLeft: Math.ceil((nextMonth.getTime() - now.getTime()) / 86_400_000),
    savedByCache: totals.reduce((s, r) => s + r.cached, 0),
    byFeature,
    recent: recent.map((r) => toObject<UsageRow>(r)),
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
  await insert(query, "usage", full);
  return full;
}

// ---- Result cache -------------------------------------------------------------

export function cacheKey(parts: unknown) {
  return crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const rows = await query(`SELECT value::text AS value FROM ai_cache WHERE key = $1`, [key]);
  return rows[0] ? (JSON.parse(rows[0].value) as T) : null;
}

export async function cacheSet(key: string, value: unknown) {
  await query(
    `INSERT INTO ai_cache (key, value) VALUES ($1, $2::text::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, created_at = now()`,
    [key, JSON.stringify(value)],
  );
  await query(`DELETE FROM ai_cache WHERE key IN (SELECT key FROM ai_cache ORDER BY created_at DESC OFFSET 2000)`);
}
