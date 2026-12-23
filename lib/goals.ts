// What each agent wants to reach in a month. goals.json: one row per agent and month that was set.
// A month without its own row uses the latest earlier one, so agents set a goal once and it carries on.
import { num, readJson, update } from "./store";

export type GoalTargets = { commission: number | null; deals: number | null; listings: number | null };
type GoalRow = GoalTargets & { ownerId: string; month: string }; // month: "YYYY-MM"

const GOALS = "goals.json";
const target = (v: unknown, max: number) => {
  const n = num(v);
  return n ? Math.min(Math.round(n), max) : null; // 0 and empty both mean "no goal"
};

export async function getGoal(ownerId: string, month: string): Promise<GoalTargets> {
  const row = (await readJson<GoalRow[]>(GOALS, []))
    .filter((g) => g.ownerId === ownerId && g.month <= month)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  return { commission: row?.commission ?? null, deals: row?.deals ?? null, listings: row?.listings ?? null };
}

export function setGoal(ownerId: string, month: string, input: Record<string, unknown>) {
  const next: GoalTargets = {
    commission: target(input.commission, 1e12),
    deals: target(input.deals, 999),
    listings: target(input.listings, 999),
  };
  return update<GoalRow, GoalTargets>(GOALS, (rows) => {
    const row = rows.find((g) => g.ownerId === ownerId && g.month === month);
    if (row) Object.assign(row, next);
    else rows.push({ ownerId, month, ...next });
    return next;
  });
}
