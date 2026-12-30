// The queue behind «Нийтлэх»: one row per listing in page_posts (lib/db.ts). lib/autopost.ts does the posting.
import { type Query, query, type Row } from "./db";

// Why a listing did not go out and needs the agent:
//   no_page    no Facebook Page is connected
//   choose     several Pages are connected and none is chosen
//   reconnect  Facebook refused the saved access
//   limited    Facebook temporarily stopped this Page from posting
//   duplicate  Facebook saw the same post already
//   rejected   Facebook refused this post (see error)
//   gave_up    Facebook could not be reached, attempt after attempt
export type BlockReason = "no_page" | "choose" | "reconnect" | "limited" | "duplicate" | "rejected" | "gave_up";
export type PostState = "pending" | "posting" | "posted" | "blocked" | "cancelled";

export type PagePost = { listingId: string; state: PostState; reason: BlockReason | ""; error: string; attempts: number; nextTryAt: string };

// Puts a listing in the queue. Use the same transaction that makes it "ready".
// sent_at is kept on purpose: it means an earlier request may have reached Facebook, so the next attempt looks
// for that post first. Facebook gets two minutes to show it.
export async function queuePost(q: Query, listingId: string) {
  await q(
    `INSERT INTO page_posts (listing_id) VALUES ($1)
     ON CONFLICT (listing_id) DO UPDATE SET state = 'pending', reason = '', error = '', attempts = 0,
       next_try_at = GREATEST(now(), page_posts.sent_at + interval '2 minutes'), updated_at = now()
     WHERE page_posts.state <> 'posting'`,
    [listingId],
  );
}

// The listing went back to draft, was sold or was posted another way. A post being sent right now checks for itself.
export async function cancelPost(q: Query, listingId: string) {
  await q(
    `UPDATE page_posts SET state = 'cancelled', updated_at = now() WHERE listing_id = $1 AND state IN ('pending', 'blocked')`,
    [listingId],
  );
}

// After the agent connects or chooses a Page: what was waiting for that goes back in the queue.
export async function requeueAfterConnect(ownerId: string) {
  await query(
    `UPDATE page_posts p SET state = 'pending', reason = '', error = '', attempts = 0, next_try_at = now(), updated_at = now()
     FROM listings l WHERE l.id = p.listing_id AND l.owner_id = $1 AND l.status = 'ready'
       AND p.state = 'blocked' AND p.reason IN ('no_page', 'choose', 'reconnect')`,
    [ownerId],
  );
}

const toPagePost = (r: Row): PagePost => ({
  listingId: r.id, state: r.state ?? "cancelled", reason: r.reason ?? "", error: r.error ?? "", attempts: r.attempts ?? 0,
  nextTryAt: new Date(r.next_try_at ?? 0).toISOString(),
});

// Every "ready" listing of this agent. One that was never queued counts as cancelled.
export async function listPagePosts(ownerId: string) {
  const rows = await query(
    `SELECT l.id, p.state, p.reason, p.error, p.attempts, p.next_try_at
     FROM listings l LEFT JOIN page_posts p ON p.listing_id = l.id WHERE l.owner_id = $1 AND l.status = 'ready'`,
    [ownerId],
  );
  return rows.map(toPagePost);
}

// "Ready" listings that will not go out until the agent does something. Listings made ready before the app did the
// posting itself have no row: they wait for the agent's word instead of all going out at once.
export async function countStuck(ownerId: string): Promise<number> {
  const [r] = await query(
    `SELECT count(*)::int AS n FROM listings l LEFT JOIN page_posts p ON p.listing_id = l.id
     WHERE l.owner_id = $1 AND l.status = 'ready' AND (p.listing_id IS NULL OR p.state IN ('blocked', 'cancelled'))`,
    [ownerId],
  );
  return r.n;
}
