// Branches (offices), and what a broker sees about their own branch.
// Brokers get numbers only: client names, phones and notes are never selected here.
import crypto from "crypto";
import { NOTHING, type Numbers, type Signals } from "./branchScore";
import { insert, query, type Row, toObject, tx } from "./db";
import { str } from "./input";
import { monthsBack } from "./kpi";
import { LIMITS } from "./limits";
import { daysBetween, dayStartOf, localDay } from "./period";
import { AuthError, roleOf } from "./session";

export type Branch = { id: string; name: string };

export async function listBranches() {
  const rows = await query(
    `SELECT b.id, b.name, (SELECT count(*)::int FROM agents a WHERE a.branch_id = b.id) AS agents FROM branches b ORDER BY lower(b.name)`);
  return rows.map((r) => toObject<Branch & { agents: number }>(r));
}

function cleanName(v: unknown) {
  const name = str(v, LIMITS.branchName);
  if (!name) throw new AuthError("Салбарын нэрийг оруулна уу");
  return name;
}
const TAKEN = "Ийм нэртэй салбар аль хэдийн байна";

export async function createBranch(nameIn: unknown) {
  const row = await insert(query, "branches", { id: crypto.randomUUID(), name: cleanName(nameIn) }, "ON CONFLICT (lower(name)) DO NOTHING");
  if (!row) throw new AuthError(TAKEN);
  return toObject<Branch>(row);
}

export async function renameBranch(id: string, nameIn: unknown) {
  const name = cleanName(nameIn);
  try {
    const rows = await query(`UPDATE branches SET name = $2 WHERE id = $1 RETURNING id, name`, [id, name]);
    return rows[0] ? toObject<Branch>(rows[0]) : null;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new AuthError(TAKEN); // the name's unique index
    throw e;
  }
}

// Only an empty branch: otherwise a broker would silently be left without one.
export function deleteBranch(id: string) {
  return tx(async (q) => {
    // Waits for anyone being moved into the branch right now (setAccess holds the row).
    if ((await q(`SELECT 1 FROM branches WHERE id = $1 FOR UPDATE`, [id])).length === 0) return false;
    if ((await q(`SELECT 1 FROM agents WHERE branch_id = $1 LIMIT 1`, [id])).length > 0) {
      throw new AuthError("Энэ салбарт агент байна. Эхлээд тэднийг өөр салбарт шилжүүлнэ үү.");
    }
    await q(`DELETE FROM branches WHERE id = $1`, [id]);
    return true;
  });
}

// ---- The broker's page -------------------------------------------------------------

export type BranchAgent = Signals & {
  id: string; name: string; phone: string;
  months: Numbers[]; // one for each of the report's months
  lastMonthSoFar: Numbers; // last month up to today's date, so a month that isn't over is compared fairly
};

const MONTHS = 6;
// Sample records (lib/samples.ts, ids starting with "demo-") never count here.

// Every counted event of the branch's agents, added up per agent, month and kind.
function monthlyNumbers(branchId: string, tz: number, since: Date, dayOfMonth: number) {
  return query(
    `WITH events AS (
       SELECT owner_id AS agent_id, 'listings' AS kind, created_at AS at, 0 AS mnt, 0 AS usd FROM listings WHERE id NOT LIKE 'demo-%'
       UNION ALL
       SELECT owner_id, 'deals', sold_at,
              CASE WHEN currency <> 'USD' THEN COALESCE(sold_price * commission_pct / 100, 0) ELSE 0 END,
              CASE WHEN currency = 'USD' THEN COALESCE(sold_price * commission_pct / 100, 0) ELSE 0 END
         FROM listings WHERE status = 'sold' AND id NOT LIKE 'demo-%'
       UNION ALL SELECT owner_id, 'viewings', at, 0, 0 FROM viewings WHERE status = 'done' AND at <= now() AND COALESCE(listing_id, '') NOT LIKE 'demo-%'
       UNION ALL SELECT owner_id, 'clients', created_at, 0, 0 FROM clients WHERE id NOT LIKE 'demo-%'
       UNION ALL SELECT agent_id, 'shares', shared_at, 0, 0 FROM shares WHERE COALESCE(listing_id, '') NOT LIKE 'demo-%'
     ), dated AS (
       SELECT e.*, (e.at AT TIME ZONE 'UTC') - $2::int * interval '1 minute' AS day
       FROM events e JOIN agents a ON a.id = e.agent_id WHERE a.branch_id = $1 AND e.at >= $3
     )
     SELECT agent_id, kind, to_char(day, 'YYYY-MM') AS month, extract(day FROM day) <= $4::int AS so_far,
            count(*)::int AS n, sum(mnt) AS mnt, sum(usd) AS usd
     FROM dated GROUP BY 1, 2, 3, 4`,
    [branchId, tz, since.toISOString(), dayOfMonth],
  );
}

// What each agent of the branch has now, and what is waiting on them.
function agentsNow(branchId: string, today: string) {
  return query(
    `SELECT a.id, a.name, a.email, a.role, a.phone,
            (SELECT count(*)::int FROM listings l WHERE l.owner_id = a.id AND l.id NOT LIKE 'demo-%' AND l.status IN ('ready', 'posted')) AS active_listings,
            (SELECT count(*)::int FROM clients c WHERE c.owner_id = a.id AND c.id NOT LIKE 'demo-%' AND c.stage NOT IN ('won', 'lost') AND c.next_follow_up < $2) AS late_calls,
            (SELECT count(*)::int FROM viewings v WHERE v.owner_id = a.id AND COALESCE(v.listing_id, '') NOT LIKE 'demo-%' AND v.status = 'scheduled' AND v.at < $2) AS open_viewings,
            (SELECT max(s.shared_at) FROM shares s WHERE s.agent_id = a.id AND COALESCE(s.listing_id, '') NOT LIKE 'demo-%') AS last_share,
            GREATEST(
              (SELECT max(GREATEST(l.created_at, l.posted_at, l.sold_at)) FROM listings l WHERE l.owner_id = a.id AND l.id NOT LIKE 'demo-%'),
              (SELECT max(c.updated_at) FROM clients c WHERE c.owner_id = a.id AND c.id NOT LIKE 'demo-%'),
              (SELECT max(GREATEST(v.created_at, CASE WHEN v.status = 'done' AND v.at <= now() THEN v.at END)) FROM viewings v WHERE v.owner_id = a.id AND COALESCE(v.listing_id, '') NOT LIKE 'demo-%'),
              (SELECT max(s.shared_at) FROM shares s WHERE s.agent_id = a.id AND COALESCE(s.listing_id, '') NOT LIKE 'demo-%')
            ) AS last_active
     FROM agents a WHERE a.branch_id = $1 ORDER BY lower(a.name), a.id`,
    [branchId, today],
  );
}

export type BranchListing = {
  id: string; agentId: string; title: string; dealType: "sale" | "rent"; price: number | null; currency: string; district: string; address: string;
  rooms: number | null; areaSqm: number | null; agentName: string;
};

export async function branchReport(branchId: string, tz: number) {
  const today = localDay(Date.now(), tz);
  const months = monthsBack(today.slice(0, 7), MONTHS);
  const since = new Date(Date.parse(`${months[0]}-01`) + tz * 60_000); // midnight on the broker's own calendar
  const [branch, people, sums, listings] = await Promise.all([
    query(`SELECT name FROM branches WHERE id = $1`, [branchId]),
    agentsNow(branchId, new Date(dayStartOf(tz)).toISOString()),
    monthlyNumbers(branchId, tz, since, Number(today.slice(8))),
    query(
      `SELECT l.id, a.id AS agent_id, l.title, l.deal_type, l.price, l.currency, l.district, l.address, l.rooms, l.area_sqm, a.name AS agent_name
       FROM listings l JOIN agents a ON a.id = l.owner_id
       WHERE a.branch_id = $1 AND l.id NOT LIKE 'demo-%' AND l.status IN ('ready', 'posted') ORDER BY l.updated_at DESC, l.id`,
      [branchId]),
  ]);

  const numbersOf = (rows: Row[]) => {
    const n = { ...NOTHING };
    for (const r of rows) {
      n[r.kind as "deals"] += r.n;
      n.commission += Number(r.mnt); // numeric columns arrive as text
      n.commissionUsd += Number(r.usd);
    }
    return n;
  };
  const daysSince = (at: string | null) => (at ? Math.max(0, daysBetween(localDay(at, tz), today)) : null);
  const agents = people
    // A broker who only runs the branch isn't one of the agents being compared.
    .filter((p) => roleOf({ email: p.email, role: p.role }) === "agent" || (p.last_active && new Date(p.last_active) >= since))
    .map((p): BranchAgent => {
      const mine = sums.filter((r) => r.agent_id === p.id);
      return {
        id: p.id, name: p.name, phone: p.phone, activeListings: p.active_listings, lateCalls: p.late_calls, openViewings: p.open_viewings,
        quietDays: daysSince(p.last_active), shareDays: daysSince(p.last_share),
        months: months.map((m) => numbersOf(mine.filter((r) => r.month === m))),
        lastMonthSoFar: numbersOf(mine.filter((r) => r.month === months[MONTHS - 2] && r.so_far)),
      };
    });
  return { name: String(branch[0]?.name ?? ""), today, months, agents, listings: listings.map((r) => toObject<BranchListing>(r)) };
}
