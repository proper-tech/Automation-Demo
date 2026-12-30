// How the broker's page turns an agent's numbers into a score, an order and things to follow up. Client-safe.
import { DEFAULT_TARGETS, KPI, pointsFor, type KpiKey } from "./kpiParts";

// `commission` is tögrög only; dollar deals stay apart because the app has no exchange rate.
export type Numbers = Record<KpiKey | "commissionUsd" | "clients", number>;
export const NOTHING: Numbers = { commission: 0, commissionUsd: 0, viewings: 0, deals: 0, listings: 0, shares: 0, clients: 0 };

export const addUp = (all: Numbers[]) =>
  all.reduce((sum, n) => Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v + n[k as keyof Numbers]])) as Numbers, NOTHING);

// Everyone is measured against the same targets here. On their own KPI page agents set their own,
// and a lower target there must not move anyone up the branch's list.
export const partsOf = (n: Numbers, months = 1) =>
  KPI.map((k) => {
    const target = DEFAULT_TARGETS[k.key] * months;
    return { ...k, value: n[k.key], target, points: pointsFor(k.max, n[k.key], target) };
  });
export const scoreOf = (n: Numbers, months = 1) => partsOf(n, months).reduce((s, p) => s + p.points, 0);

// Best first. Equal results share a place; `top` is false for people who have nothing yet.
export function ranked<T extends { name: string }>(rows: T[], by: (row: T) => number, tie: (row: T) => number) {
  const sorted = [...rows].sort((a, b) => by(b) - by(a) || tie(b) - tie(a) || a.name.localeCompare(b.name, "mn"));
  return sorted.map((row) => {
    const place = sorted.findIndex((o) => by(o) === by(row) && tie(o) === tie(row)) + 1;
    return { row, value: by(row), place, top: place === 1 && by(row) + tie(row) > 0 };
  });
}

export const QUIET_DAYS = 7;
export type Signals = { activeListings: number; quietDays: number | null; shareDays: number | null; lateCalls: number; openViewings: number };

// What a broker may want to talk to the agent about today. quietDays is null when they have never entered anything.
export function concerns(s: Signals) {
  const out: string[] = [];
  const quiet = s.quietDays === null || s.quietDays >= QUIET_DAYS;
  if (s.quietDays === null) out.push("Бүртгүүлснээсээ хойш юу ч оруулаагүй");
  else if (quiet) out.push(`${s.quietDays} хоног апп-д юу ч оруулаагүй`);
  if (s.lateCalls) out.push(`${s.lateCalls} үйлчлүүлэгч рүү залгах хугацаа өнгөрсөн`);
  if (s.openViewings) out.push(`${s.openViewings} үзлэг болсон эсэхийг тэмдэглээгүй`);
  if (!quiet && s.activeListings && (s.shareDays === null || s.shareDays >= QUIET_DAYS)) out.push(`Сүүлийн ${QUIET_DAYS} хоногт зараа группт тавиагүй`);
  return out;
}
