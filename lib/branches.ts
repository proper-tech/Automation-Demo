// Branches (offices), and what a broker sees about their own branch.
// Brokers get numbers only: client names, phones and notes are never selected here.
import crypto from "crypto";
import { insert, query, toObject, tx } from "./db";
import { str } from "./input";
import { LIMITS } from "./limits";
import { AuthError } from "./session";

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

export type AgentResults = {
  id: string; name: string; activeListings: number; commission: number; commissionUsd: number;
  deals: number; viewings: number; newListings: number; newClients: number; shares: number;
};

// Results since a moment, one row per agent of the branch.
async function resultsSince(branchId: string, since: Date): Promise<AgentResults[]> {
  const rows = await query(
    `SELECT a.id, a.name, l.active_listings, l.commission_mnt, l.commission_usd, l.deals, l.new_listings,
            (SELECT count(*)::int FROM viewings v WHERE v.owner_id = a.id AND v.status = 'done' AND v.at >= $2 AND v.at <= now()) AS viewings,
            (SELECT count(*)::int FROM clients c WHERE c.owner_id = a.id AND c.created_at >= $2) AS new_clients,
            (SELECT count(*)::int FROM shares s WHERE s.agent_id = a.id AND s.shared_at >= $2) AS shares
     FROM agents a, LATERAL (
       SELECT count(*) FILTER (WHERE status IN ('ready', 'posted'))::int AS active_listings,
              count(*) FILTER (WHERE created_at >= $2)::int AS new_listings,
              count(*) FILTER (WHERE status = 'sold' AND sold_at >= $2)::int AS deals,
              COALESCE(sum(sold_price * commission_pct / 100) FILTER (WHERE status = 'sold' AND sold_at >= $2 AND currency <> 'USD'), 0) AS commission_mnt,
              COALESCE(sum(sold_price * commission_pct / 100) FILTER (WHERE status = 'sold' AND sold_at >= $2 AND currency = 'USD'), 0) AS commission_usd
       FROM listings WHERE owner_id = a.id) l
     WHERE a.branch_id = $1 ORDER BY lower(a.name), a.id`,
    [branchId, since.toISOString()],
  );
  return rows.map((r) => ({
    id: r.id, name: r.name, activeListings: r.active_listings, deals: r.deals, viewings: r.viewings,
    commission: Number(r.commission_mnt), commissionUsd: Number(r.commission_usd), // numeric columns arrive as text
    newListings: r.new_listings, newClients: r.new_clients, shares: r.shares,
  }));
}

export type BranchListing = {
  id: string; title: string; dealType: "sale" | "rent"; price: number | null; currency: string; district: string; address: string;
  rooms: number | null; areaSqm: number | null; agentName: string;
};

export async function branchReport(branchId: string, tz: number) {
  const now = new Date(Date.now() - tz * 60_000); // read with getUTC*: the broker's own calendar
  const startOf = (month: number) => new Date(Date.UTC(now.getUTCFullYear(), month, 1) + tz * 60_000);
  const [branch, month, quarter, listings] = await Promise.all([
    query(`SELECT name FROM branches WHERE id = $1`, [branchId]),
    resultsSince(branchId, startOf(now.getUTCMonth())),
    resultsSince(branchId, startOf(Math.floor(now.getUTCMonth() / 3) * 3)),
    query(
      `SELECT l.id, l.title, l.deal_type, l.price, l.currency, l.district, l.address, l.rooms, l.area_sqm, a.name AS agent_name
       FROM listings l JOIN agents a ON a.id = l.owner_id
       WHERE a.branch_id = $1 AND l.status IN ('ready', 'posted') ORDER BY l.updated_at DESC, l.id`,
      [branchId]),
  ]);
  return { name: String(branch[0]?.name ?? ""), month, quarter, listings: listings.map((r) => toObject<BranchListing>(r)) };
}
