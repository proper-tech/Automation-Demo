// Facebook groups each agent shares into, and a record of every share with its post link as proof.
// Agents always share by hand from their own Facebook account. Nothing here posts to groups.
//
// Two collections, kept flat so they map straight onto database tables later:
//   groups.json  one row per saved group   (id, ownerId, name, url, createdAt)
//   shares.json  one row per shared post   (id, agentId, listingId, groupId, groupName, postUrl, sharedAt)
import crypto from "crypto";
import { readJson, str, update } from "./store";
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

const GROUPS = "groups.json";
const SHARES = "shares.json";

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
  return (await readJson<Group[]>(GROUPS, []))
    .filter((g) => g.ownerId === ownerId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function addGroup(ownerId: string, input: Record<string, unknown>) {
  const url = normalizeGroupUrl(input.url);
  if (!url) throw new ShareError("Facebook группийн холбоосыг оруулна уу. Жишээ нь: facebook.com/groups/...");
  const name = str(input.name, LIMITS.groupName) || url.split("/").pop()!;
  return update<Group, Group>(GROUPS, (rows) => {
    if (rows.some((g) => g.ownerId === ownerId && g.url.toLowerCase() === url.toLowerCase())) {
      throw new ShareError("Энэ групп таны жагсаалтад аль хэдийн байна");
    }
    if (rows.filter((g) => g.ownerId === ownerId).length >= LIMITS.groupsPerAgent) {
      throw new ShareError(`Хамгийн ихдээ ${LIMITS.groupsPerAgent} групп хадгална`);
    }
    const g: Group = { id: crypto.randomUUID(), ownerId, name, url, createdAt: new Date().toISOString() };
    rows.push(g);
    return g;
  });
}

export function renameGroup(ownerId: string, id: string, name: unknown) {
  const clean = str(name, LIMITS.groupName);
  if (!clean) throw new ShareError("Группийн нэрээ оруулна уу");
  return update<Group, Group | null>(GROUPS, (rows) => {
    const g = rows.find((x) => x.id === id && x.ownerId === ownerId);
    if (g) g.name = clean;
    return g ?? null;
  });
}

// Past shares stay: they are the agent's record of work.
export function deleteGroup(ownerId: string, id: string) {
  return update<Group, boolean>(GROUPS, (rows) => {
    const i = rows.findIndex((x) => x.id === id && x.ownerId === ownerId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
}

// ---- Shares --------------------------------------------------------------------

export async function listShares(agentId: string, listingId?: string) {
  return (await readJson<Share[]>(SHARES, []))
    .filter((s) => s.agentId === agentId && (!listingId || s.listingId === listingId))
    .sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));
}

export async function recordShare(agentId: string, listingId: string, input: Record<string, unknown>) {
  const group = (await listGroups(agentId)).find((g) => g.id === input.groupId);
  if (!group) throw new ShareError("Групп олдсонгүй");
  // The link is optional proof. Without one, a second tap for the same group on the same day is ignored.
  const given = str(input.postUrl, LIMITS.link);
  const postUrl = given ? normalizePostUrl(given, group.url) : "";
  if (postUrl === null) throw new ShareError("Группт гарсан постынхоо холбоосыг буулгана уу (facebook.com/...)");
  const today = new Date().toISOString().slice(0, 10);
  return update<Share, Share>(SHARES, (rows) => {
    if (postUrl && rows.some((s) => s.agentId === agentId && s.postUrl === postUrl)) {
      throw new ShareError("Энэ холбоос аль хэдийн бүртгэгдсэн байна");
    }
    const same = rows.find(
      (s) => s.agentId === agentId && s.listingId === listingId && s.groupId === group.id && !s.postUrl && !postUrl && s.sharedAt.startsWith(today),
    );
    if (same) return same;
    const s: Share = {
      id: crypto.randomUUID(),
      agentId,
      listingId,
      groupId: group.id,
      groupName: group.name,
      postUrl,
      sharedAt: new Date().toISOString(),
    };
    rows.push(s);
    return s;
  });
}

// Add the proof link to a share that was confirmed with one tap.
export async function addShareLink(agentId: string, id: string, link: unknown) {
  const rows = await readJson<Share[]>(SHARES, []);
  const share = rows.find((s) => s.id === id && s.agentId === agentId);
  if (!share) return null;
  const group = (await listGroups(agentId)).find((g) => g.id === share.groupId);
  const postUrl = normalizePostUrl(link, group?.url);
  if (!postUrl) throw new ShareError("Группт гарсан постынхоо холбоосыг буулгана уу (facebook.com/...)");
  return update<Share, Share | null>(SHARES, (all) => {
    if (all.some((s) => s.agentId === agentId && s.postUrl === postUrl && s.id !== id)) {
      throw new ShareError("Энэ холбоос аль хэдийн бүртгэгдсэн байна");
    }
    const s = all.find((x) => x.id === id && x.agentId === agentId);
    if (s) s.postUrl = postUrl;
    return s ?? null;
  });
}

export function deleteShare(agentId: string, id: string) {
  return update<Share, boolean>(SHARES, (rows) => {
    const i = rows.findIndex((s) => s.id === id && s.agentId === agentId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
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
