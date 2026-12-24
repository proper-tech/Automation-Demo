// How many times clients opened a listing's public link (/p/<id>).
// Only a number per listing and day is kept: nothing about who opened it.
import { query } from "./db";

// Link previews (Messenger, Viber, Telegram...) and crawlers. Most never run the page's script
// that reports an open; this catches the ones that do. Real browsers all start with "Mozilla/".
// (?<!cu): Cubot is a phone brand.
const BOT = /(?<!cu)bot\b|crawl|spider|slurp|facebookexternalhit|meta-external|preview|headless|lighthouse/i;
export const isBot = (ua: string | null) => !ua || !ua.startsWith("Mozilla/") || BOT.test(ua);

export async function recordOpen(listingId: string) {
  await query(
    `INSERT INTO link_opens (listing_id, day, opens) VALUES ($1, (now() AT TIME ZONE 'Asia/Ulaanbaatar')::date, 1)
     ON CONFLICT (listing_id, day) DO UPDATE SET opens = link_opens.opens + 1`,
    [listingId],
  );
}

export type Opens = { total: number; week: number };

export async function opensFor(listingIds: string[]): Promise<Record<string, Opens>> {
  if (listingIds.length === 0) return {};
  const rows = await query(
    `SELECT listing_id, sum(opens)::int AS total,
            coalesce(sum(opens) FILTER (WHERE day > (now() AT TIME ZONE 'Asia/Ulaanbaatar')::date - 7), 0)::int AS week
     FROM link_opens WHERE listing_id IN (SELECT jsonb_array_elements_text($1::text::jsonb)) GROUP BY listing_id`,
    [JSON.stringify(listingIds)],
  );
  return Object.fromEntries(rows.map((r) => [r.listing_id, { total: Number(r.total), week: Number(r.week) }]));
}

// The day counting began on this database (set in lib/db.ts). Opens before it were never recorded.
export async function countingSince(): Promise<string | null> {
  const rows = await query(`SELECT applied_at FROM migrations WHERE name = 'link_opens_since'`);
  return rows[0] ? new Date(rows[0].applied_at).toISOString() : null;
}

export async function deleteOpens(listingIds: string[]) {
  if (listingIds.length === 0) return;
  await query(`DELETE FROM link_opens WHERE listing_id IN (SELECT jsonb_array_elements_text($1::text::jsonb))`, [JSON.stringify(listingIds)]);
}
