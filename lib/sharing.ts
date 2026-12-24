// Facebook groups each agent shares into, and a record of every share with its post link as proof.
// Agents always share by hand from their own Facebook account. Nothing here posts to groups.
// Tables: groups, shares (lib/db.ts).
import crypto from "crypto";
import { insert, patch, query, type Row, toObject, tx } from "./db";
import { str } from "./input";
import { LIMITS } from "./limits";
import type { Listing } from "./listings";

export type Group = { id: string; ownerId: string; name: string; url: string; createdAt: string };
export type Share = {
  id: string;
  agentId: string;
  listingId: string;
  groupId: string;
  groupName: string; // kept so old shares still read well after a group is removed
  postUrl: string; // the agent's post in the group; "" when they confirmed with one tap and added no link
  sharedAt: string;
};

// How many group shares make a full day. A fixed default until managers can set it per office.
export const DAILY_SHARE_GOAL = 3;
// A listing counts as "already shared" in a group for this many days.
export const RESHARE_AFTER_DAYS = 7;

export class ShareError extends Error {}

const FB_HOSTS = /^(?:www\.|m\.|web\.|mbasic\.)?(?:facebook\.com|fb\.com)$/i;

function parseFbUrl(v: unknown): URL | null {
  let raw = str(v, LIMITS.link);
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const u = new URL(raw);
    return FB_HOSTS.test(u.hostname) || u.hostname.toLowerCase() === "fb.watch" ? u : null;
  } catch {
    return null;
  }
}

// https://www.facebook.com/groups/<id or name>  (query and trailing parts dropped)
export function normalizeGroupUrl(v: unknown): string | null {
  const u = parseFbUrl(v);
  const m = u?.pathname.match(/^\/groups\/([^/]+)/i);
  return m ? `https://www.facebook.com/groups/${m[1]}` : null;
}

// Any Facebook link that points at a post, not just at the group itself.
export function normalizePostUrl(v: unknown, groupUrl?: string): string | null {
  const u = parseFbUrl(v);
  if (!u) return null;
  const path = u.pathname.replace(/\/+$/, "");
  if (!path || path === "/") return null;
  if (groupUrl && `https://www.facebook.com${path}`.toLowerCase() === groupUrl.toLowerCase() && !u.search) return null;
  return u.toString();
}

// The listing's post on the Facebook Page: a full link, or the Graph API post id ("<page id>_<post id>").
export function normalizePagePost(v: unknown): string | null {
  const raw = str(v, LIMITS.link);
  if (/^\d+(?:_\d+)?$/.test(raw)) return `https://www.facebook.com/${raw}`;
  const u = normalizePostUrl(raw);
  return u && !/^\/groups\//i.test(new URL(u).pathname) ? u : null;
}

// ---- Groups --------------------------------------------------------------------

export async function listGroups(ownerId: string) {
  const rows = await query(`SELECT * FROM groups WHERE owner_id = $1 ORDER BY created_at, id`, [ownerId]);
  return rows.map((r) => toObject<Group>(r));
}

export async function addGroup(ownerId: string, input: Record<string, unknown>) {
  const url = normalizeGroupUrl(input.url);
  if (!url) throw new ShareError("Facebook группийн холбоосыг оруулна уу. Жишээ нь: facebook.com/groups/...");
  const name = str(input.name, LIMITS.groupName) || url.split("/").pop()!;
  const [{ count }] = await query(`SELECT count(*)::int AS count FROM groups WHERE owner_id = $1`, [ownerId]);
  if (count >= LIMITS.groupsPerAgent) throw new ShareError(`Хамгийн ихдээ ${LIMITS.groupsPerAgent} групп хадгална`);
  const row = await insert(query, "groups",
    { id: crypto.randomUUID(), ownerId, name, url, createdAt: new Date().toISOString() },
    "ON CONFLICT (owner_id, lower(url)) DO NOTHING");
  if (!row) throw new ShareError("Энэ групп таны жагсаалтад аль хэдийн байна");
  return toObject<Group>(row);
}

export async function renameGroup(ownerId: string, id: string, name: unknown) {
  const clean = str(name, LIMITS.groupName);
  if (!clean) throw new ShareError("Группийн нэрээ оруулна уу");
  const row = await patch(query, "groups", { id, ownerId }, { name: clean });
  return row && toObject<Group>(row);
}

// Past shares stay: they are the agent's record of work.
export async function deleteGroup(ownerId: string, id: string) {
  return (await query(`DELETE FROM groups WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, ownerId])).length > 0;
}

// ---- Shares --------------------------------------------------------------------

// listingId and groupId are "" when that listing or group was deleted.
const shareFromRow = (r: Row): Share => ({ ...toObject<Share>(r), listingId: r.listing_id ?? "", groupId: r.group_id ?? "" });

export async function listShares(agentId: string, listingId?: string) {
  const rows = await query(
    `SELECT * FROM shares WHERE agent_id = $1 AND ($2::text IS NULL OR listing_id = $2) ORDER BY shared_at DESC, id`,
    [agentId, listingId || null],
  );
  return rows.map(shareFromRow);
}

export async function recordShare(agentId: string, listingId: string, input: Record<string, unknown>) {
  const group = (await listGroups(agentId)).find((g) => g.id === input.groupId);
  if (!group) throw new ShareError("Групп олдсонгүй");
  // The link is optional proof. Without one, a second tap for the same group on the same day is ignored.
  const given = str(input.postUrl, LIMITS.link);
  const postUrl = given ? normalizePostUrl(given, group.url) : "";
  if (postUrl === null) throw new ShareError("Группт гарсан постынхоо холбоосыг буулгана уу (facebook.com/...)");
  return tx(async (q) => {
    if (!postUrl) {
      await q(`SELECT 1 FROM groups WHERE id = $1 FOR UPDATE`, [group.id]); // two quick taps take turns
      const same = await q(
        `SELECT * FROM shares WHERE agent_id = $1 AND listing_id = $2 AND group_id = $3 AND post_url = '' AND shared_at >= $4`,
        [agentId, listingId, group.id, `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`],
      );
      if (same[0]) return shareFromRow(same[0]);
    }
    const row = await insert(q, "shares", {
      id: crypto.randomUUID(), agentId, listingId, groupId: group.id, groupName: group.name, postUrl, sharedAt: new Date().toISOString(),
    }, "ON CONFLICT (agent_id, post_url) WHERE post_url <> '' DO NOTHING");
    if (!row) throw new ShareError("Энэ холбоос аль хэдийн бүртгэгдсэн байна");
    return shareFromRow(row);
  });
}

// Add the proof link to a share that was confirmed with one tap.
export async function addShareLink(agentId: string, id: string, link: unknown) {
  const [found] = await query(
    `SELECT g.url FROM shares s LEFT JOIN groups g ON g.id = s.group_id WHERE s.id = $1 AND s.agent_id = $2`, [id, agentId]);
  if (!found) return null;
  const postUrl = normalizePostUrl(link, found.url ?? undefined);
  if (!postUrl) throw new ShareError("Группт гарсан постынхоо холбоосыг буулгана уу (facebook.com/...)");
  const rows = await query(
    `UPDATE shares SET post_url = $3 WHERE id = $1 AND agent_id = $2
       AND NOT EXISTS (SELECT 1 FROM shares o WHERE o.agent_id = $2 AND o.post_url = $3 AND o.id <> $1) RETURNING *`,
    [id, agentId, postUrl],
  );
  if (!rows[0]) throw new ShareError("Энэ холбоос аль хэдийн бүртгэгдсэн байна");
  return shareFromRow(rows[0]);
}

export async function deleteShare(agentId: string, id: string) {
  return (await query(`DELETE FROM shares WHERE id = $1 AND agent_id = $2 RETURNING id`, [id, agentId])).length > 0;
}

// ---- Today's task ----------------------------------------------------------------

export const shareable = (l: Pick<Listing, "status">) => l.status === "ready" || l.status === "posted";

// Progress towards today's goal and the listings most worth sharing next:
// those with the most saved groups they haven't been shared to lately, newest listing first.
export function dailyTask(listings: Listing[], groups: Group[], shares: Share[], dayStart: number) {
  const recent = Date.now() - RESHARE_AFTER_DAYS * 86_400_000;
  const doneToday = shares.filter((s) => new Date(s.sharedAt).getTime() >= dayStart).length;
  const next = listings
    .filter(shareable)
    .map((l) => {
      const fresh = new Set(
        shares.filter((s) => s.listingId === l.id && new Date(s.sharedAt).getTime() >= recent).map((s) => s.groupId),
      );
      return {
        id: l.id,
        title: l.title,
        image: l.images[0] ?? null,
        openGroups: groups.filter((g) => !fresh.has(g.id)).length,
        updatedAt: l.updatedAt,
      };
    })
    .filter((x) => x.openGroups > 0)
    .sort((a, b) => b.openGroups - a.openGroups || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3)
    .map(({ updatedAt: _u, ...x }) => x);
  return { goal: DAILY_SHARE_GOAL, doneToday, groups: groups.length, next };
}
