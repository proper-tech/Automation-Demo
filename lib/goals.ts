// What each agent wants to reach in a month. Table goals: one row per agent and month that was set.
// A month without its own row uses the latest earlier one, so agents set a goal once and it carries on.
import { query, toObject } from "./db";
import { num } from "./input";

export type GoalTargets = { commission: number | null; deals: number | null; listings: number | null };

const target = (v: unknown, max: number) => {
  const n = num(v);
  return n ? Math.min(Math.round(n), max) : null; // 0 and empty both mean "no goal"
};

// month: "YYYY-MM"
export async function getGoal(ownerId: string, month: string): Promise<GoalTargets> {
  const rows = await query(
    `SELECT commission, deals, listings FROM goals WHERE owner_id = $1 AND month <= $2 ORDER BY month DESC LIMIT 1`, [ownerId, month]);
  return rows[0] ? toObject<GoalTargets>(rows[0]) : { commission: null, deals: null, listings: null };
}

export async function setGoal(ownerId: string, month: string, input: Record<string, unknown>) {
  const next: GoalTargets = {
    commission: target(input.commission, 1e12),
    deals: target(input.deals, 999),
    listings: target(input.listings, 999),
  };
  await query(
    `INSERT INTO goals (owner_id, month, commission, deals, listings) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (owner_id, month) DO UPDATE SET commission = EXCLUDED.commission, deals = EXCLUDED.deals, listings = EXCLUDED.listings`,
    [ownerId, month, next.commission, next.deals, next.listings],
  );
  return next;
}
