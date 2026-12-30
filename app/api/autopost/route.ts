import { after } from "next/server";
import { autopostLater } from "@/lib/autopost";
import { listPagePosts, queuePost, requeueAfterConnect } from "@/lib/autopostQueue";
import { query } from "@/lib/db";
import { listPages } from "@/lib/fbPages";
import { getListing } from "@/lib/listings";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // posting goes on after the answer

// GET → { pages, pageId, posts }: where this agent's listings go, and how far each waiting one is.
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const [pages, [row], posts] = await Promise.all([
    listPages(agent.id),
    query(`SELECT autopost_page_id FROM agents WHERE id = $1`, [agent.id]),
    listPagePosts(agent.id),
  ]);
  const chosen = pages.find((p) => p.id === row?.autopost_page_id) ?? (pages.length === 1 ? pages[0] : null);
  // A retry that is due needn't wait for the next scheduled run while the agent is looking.
  if (posts.some((p) => p.state === "pending" && Date.parse(p.nextTryAt) <= Date.now())) after(autopostLater({ ownerId: agent.id }));
  return Response.json({ pages: pages.map((p) => ({ id: p.id, name: p.name })), pageId: chosen?.id ?? null, posts });
}

// POST { listingId } → put a waiting listing (back) in the queue now
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const { listingId } = await req.json().catch(() => ({}));
  const listing = await getListing(String(listingId ?? ""));
  if (!listing || listing.ownerId !== agent.id) return Response.json({ error: "Зар олдсонгүй" }, { status: 404 });
  if (listing.status !== "ready") return Response.json({ error: "Энэ зар нийтлэхээр хүлээгдээгүй байна" }, { status: 409 });
  await queuePost(query, listing.id);
  after(autopostLater({ listingId: listing.id }));
  return Response.json({ ok: true });
}

// PATCH { pageId } → choose which connected Page listings go to
export async function PATCH(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const { pageId } = await req.json().catch(() => ({}));
  if (!(await listPages(agent.id)).some((p) => p.id === pageId)) return Response.json({ error: "Хуудас олдсонгүй" }, { status: 404 });
  await query(`UPDATE agents SET autopost_page_id = $2 WHERE id = $1`, [agent.id, pageId]);
  await requeueAfterConnect(agent.id);
  after(autopostLater({ ownerId: agent.id }));
  return Response.json({ ok: true });
}
