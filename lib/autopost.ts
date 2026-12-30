// Posts "ready" listings to the agent's own Facebook Page.
// It runs right after «Нийтлэх», and every 15 minutes for what is left (app/api/jobs/autopost, vercel.json).
//
// A listing must never be posted twice, but Facebook has no "only once" key for posts. So:
//   - a row is claimed before work starts, and every later step needs that same claim;
//   - sent_at is saved just before the post is sent. If no clear answer comes back, the next attempt first looks
//     for the post on the Page and only sends again when it isn't there.
import crypto from "crypto";
import type { BlockReason } from "./autopostQueue";
import { query, type Row, tx } from "./db";
import { getPageForAgent, listPages, type PageWithToken } from "./fbPages";
import { graphGet, GraphError, graphPost } from "./graph";
import { getListing, type Listing } from "./listings";
import { buildPostText } from "./postText";
import { getAgent } from "./session";
import { normalizePagePost } from "./sharing";
import { facebookPhoto, readUpload } from "./uploads";

const MAX_ATTEMPTS = 6;
const LEASE_MIN = 5; // longer than any function here may run, so an older claim means that run died

type Job = { listingId: string; claim: string; attempts: number; pageId: string | null; message: string | null; sentAt: Date | null };

class Blocked extends Error {
  constructor(public reason: BlockReason, detail = "") {
    super(detail);
  }
}

// ---- What an error from Facebook means --------------------------------------------
// Codes: developers.facebook.com/docs/graph-api/guides/error-handling

const BUSY = new Set([4, 17, 32, 341, 613, 80001]);
const UNCLEAR = new Set([1, 2]);

const unclear = (e: unknown) => !(e instanceof GraphError) || e.status >= 500 || e.code === undefined || UNCLEAR.has(e.code);

// Why it is no use trying again on our own; null when it is.
function blockReason(e: unknown): BlockReason | null {
  if (e instanceof Blocked) return e.reason;
  if (!(e instanceof GraphError) || e.code === undefined) return null;
  const c = e.code;
  if (c === 190 || c === 102 || c === 3 || c === 10 || (c >= 200 && c <= 299)) return "reconnect";
  if (c === 368) return "limited";
  if (c === 506) return "duplicate";
  return BUSY.has(c) || unclear(e) ? null : "rejected";
}

// ---- The queue ---------------------------------------------------------------------

async function claimNext(only: { listingId?: string; ownerId?: string }): Promise<Job | null> {
  const [r] = await query(
    `UPDATE page_posts SET state = 'posting', claim = $1, claimed_at = now(), attempts = attempts + 1, updated_at = now()
     WHERE listing_id = (
       SELECT p.listing_id FROM page_posts p JOIN listings l ON l.id = p.listing_id
       WHERE ((p.state = 'pending' AND p.next_try_at <= now())
           OR (p.state = 'posting' AND p.claimed_at < now() - interval '${LEASE_MIN} minutes'))
         AND ($2::text IS NULL OR p.listing_id = $2) AND ($3::text IS NULL OR l.owner_id = $3)
       ORDER BY p.next_try_at LIMIT 1 FOR UPDATE OF p SKIP LOCKED)
     RETURNING *`,
    [crypto.randomUUID(), only.listingId ?? null, only.ownerId ?? null],
  );
  return r ? toJob(r) : null;
}

const toJob = (r: Row): Job => ({
  listingId: r.listing_id, claim: r.claim, attempts: r.attempts, pageId: r.page_id, message: r.message,
  sentAt: r.sent_at ? new Date(r.sent_at) : null,
});

async function choosePage(ownerId: string): Promise<PageWithToken> {
  const [pages, [agent]] = await Promise.all([
    listPages(ownerId),
    query(`SELECT autopost_page_id FROM agents WHERE id = $1`, [ownerId]),
  ]);
  if (pages.length === 0) throw new Blocked("no_page");
  const page = pages.find((p) => p.id === agent?.autopost_page_id) ?? (pages.length === 1 ? pages[0] : null);
  if (!page) throw new Blocked("choose");
  return openPage(ownerId, page.id);
}

async function openPage(ownerId: string, pageId: string): Promise<PageWithToken> {
  let page: PageWithToken | null = null;
  try {
    page = await getPageForAgent(ownerId, pageId);
  } catch (e) {
    console.error("[autopost] stored Page token is unreadable:", e); // APP_SECRET was changed
  }
  if (!page) throw new Blocked("reconnect");
  return page;
}

// ---- Facebook ------------------------------------------------------------------------

const sameText = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

// The post an earlier attempt may have made, or null when it isn't on the Page.
async function findSent(page: PageWithToken, message: string, sentAt: Date): Promise<string | null> {
  const from = sentAt.getTime() - 120_000; // our clock and Facebook's may differ
  let after: string | undefined;
  for (let i = 0; i < 5; i++) {
    const data = await graphGet(`${page.id}/published_posts`, page.token, {
      fields: "id,message,created_time", limit: "50", ...(after ? { after } : {}),
    });
    const posts = (data.data ?? []) as { id: string; message?: string; created_time?: string }[];
    const recent = posts.filter((p) => !p.created_time || new Date(p.created_time).getTime() >= from);
    for (const p of recent.filter((x) => sameText(x.message ?? "", message))) {
      // Two listings can have the same text: a post that already belongs to one of them is not this one.
      if ((await query(`SELECT 1 FROM page_posts WHERE post_id = $1`, [p.id])).length === 0) return p.id;
    }
    after = data.paging?.cursors?.after;
    if (!data.paging?.next || !after || recent.length < posts.length) return null;
  }
  // Too many posts to be sure. Not sending is the safe side.
  throw new Error("Өмнөх оролдлого амжилттай болсон эсэхийг шалгаж чадсангүй");
}

async function uploadPhotos(page: PageWithToken, names: string[]) {
  const ids: string[] = [];
  for (let i = 0; i < names.length; i += 3) {
    const group = await Promise.all(names.slice(i, i + 3).map(async (name) => {
      const data = await readUpload(name);
      if (!data) return null;
      const body = new FormData();
      body.append("source", new Blob([new Uint8Array(await facebookPhoto(name, data))], { type: "image/jpeg" }), "photo.jpg");
      body.append("published", "false");
      return String((await graphPost(`${page.id}/photos`, page.token, body)).id);
    }));
    ids.push(...group.filter((x): x is string => x !== null));
  }
  return ids;
}

// ---- One listing ---------------------------------------------------------------------

type Outcome = "posted" | "cancelled" | "retry" | "blocked";

// Returns the id of the post on Facebook, or null when the listing is no longer to be posted.
async function send(job: Job, listing: Listing | null): Promise<string | null> {
  if (!listing?.ownerId) return null;
  if (job.sentAt && job.pageId && job.message !== null) {
    const found = await findSent(await openPage(listing.ownerId, job.pageId), job.message, job.sentAt);
    if (found) return found;
    await query(`UPDATE page_posts SET sent_at = NULL WHERE listing_id = $1 AND claim = $2`, [job.listingId, job.claim]);
  }
  if (listing.status !== "ready") return null;
  const page = await choosePage(listing.ownerId);
  const owner = await getAgent(listing.ownerId);
  const message = buildPostText({
    ...listing, agentName: owner?.name || listing.agentName, agentPhone: owner?.phone || listing.agentPhone,
  });
  const photos = await uploadPhotos(page, listing.images);

  // Last look before it becomes public: still ours, and still meant to be posted.
  const go = await query(
    `UPDATE page_posts SET sent_at = now(), page_id = $3, message = $4 WHERE listing_id = $1 AND claim = $2 AND state = 'posting'
       AND EXISTS (SELECT 1 FROM listings WHERE id = $1 AND status = 'ready') RETURNING 1 AS ok`,
    [job.listingId, job.claim, page.id, message],
  );
  if (go.length === 0) return null;
  const body = new URLSearchParams({ message });
  photos.forEach((id, i) => body.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
  try {
    const post = await graphPost(`${page.id}/feed`, page.token, body);
    if (!post.id) throw new Error("Facebook постын дугаар буцаасангүй");
    return String(post.id);
  } catch (e) {
    // A clear "no" means nothing was posted.
    if (!unclear(e)) await query(`UPDATE page_posts SET sent_at = NULL WHERE listing_id = $1 AND claim = $2`, [job.listingId, job.claim]);
    throw e;
  }
}

async function run(job: Job): Promise<Outcome> {
  const where = `WHERE listing_id = $1 AND claim = $2 AND state = 'posting'`;
  try {
    const postId = await send(job, await getListing(job.listingId));
    if (!postId) {
      // Taken back while we worked. If the agent pressed «Нийтлэх» again in that moment, it stays in the queue.
      await query(
        `UPDATE page_posts SET updated_at = now(), state = CASE WHEN EXISTS
           (SELECT 1 FROM listings WHERE id = $1 AND status = 'ready') THEN 'pending' ELSE 'cancelled' END ${where}`,
        [job.listingId, job.claim],
      );
      return "cancelled";
    }
    await tx(async (q) => {
      await q(
        `UPDATE page_posts SET state = 'posted', reason = '', error = '', post_id = $3, sent_at = NULL, updated_at = now() ${where}`,
        [job.listingId, job.claim, postId],
      );
      // It is on Facebook now, even if the agent made it a draft in the last second. A sold listing stays sold.
      await q(
        `UPDATE listings SET page_post_url = $2, posted_at = now(), updated_at = now(),
           status = CASE WHEN status = 'sold' THEN 'sold' ELSE 'posted' END WHERE id = $1`,
        [job.listingId, normalizePagePost(postId) ?? ""],
      );
    });
    return "posted";
  } catch (e) {
    const reason = blockReason(e) ?? (job.attempts >= MAX_ATTEMPTS ? "gave_up" : null);
    const text = (e as Error).message.slice(0, 500);
    if (text) console.error(`[autopost] listing ${job.listingId}, attempt ${job.attempts}: ${text}`);
    // 15 min, 30 min, 1 h, 2 h, 4 h; at least an hour when Facebook asks for fewer requests.
    const wait = Math.max(15 * 2 ** (job.attempts - 1), e instanceof GraphError && BUSY.has(e.code ?? 0) ? 60 : 0);
    await query(
      `UPDATE page_posts SET state = $3, reason = $4, error = $5, next_try_at = now() + ($6::text || ' minutes')::interval, updated_at = now() ${where}`,
      [job.listingId, job.claim, reason ? "blocked" : "pending", reason ?? "", text, String(wait)],
    );
    return reason ? "blocked" : "retry";
  }
}

// Posts what is due, one after another, and starts nothing new after `ms`.
export async function runAutopost(only: { listingId?: string; ownerId?: string } = {}, ms = 25_000) {
  const until = Date.now() + ms;
  const done: Record<Outcome, number> = { posted: 0, cancelled: 0, retry: 0, blocked: 0 };
  do {
    const job = await claimNext(only);
    if (!job) break;
    done[await run(job)]++;
  } while (Date.now() < until);
  return done;
}

// For after(): the agent already has their answer, so an error only goes to the log.
export const autopostLater = (only: { listingId?: string; ownerId?: string }) => () =>
  runAutopost(only).then(() => undefined, (e) => console.error("[autopost]", e));
