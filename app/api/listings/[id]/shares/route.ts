import { getListing } from "@/lib/listings";
import { addShareLink, deleteShare, listGroups, listShares, recordShare, shareable, ShareError } from "@/lib/sharing";
import { requireAgent } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

async function ownListing(agentId: string, id: string) {
  const l = await getListing(id);
  return l && l.ownerId === agentId ? l : null;
}
const notFound = () => Response.json({ error: "Зар олдсонгүй" }, { status: 404 });

// GET → { groups, shares } for the share screen of one listing
export async function GET(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await ownListing(agent.id, (await params).id);
  if (!listing) return notFound();
  const [groups, shares] = await Promise.all([listGroups(agent.id), listShares(agent.id, listing.id)]);
  return Response.json({ groups, shares });
}

// POST { groupId, postUrl? } → record that the agent shared this listing in a group
export async function POST(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await ownListing(agent.id, (await params).id);
  if (!listing) return notFound();
  if (!shareable(listing)) {
    return Response.json({ error: "Эхлээд зараа «Нийтлэх» дарж идэвхжүүлнэ үү" }, { status: 400 });
  }
  try {
    return Response.json({ share: await recordShare(agent.id, listing.id, await req.json()) }, { status: 201 });
  } catch (e) {
    if (e instanceof ShareError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// PATCH ?share=<id> { postUrl } → add the proof link to a share confirmed with one tap
export async function PATCH(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await ownListing(agent.id, (await params).id);
  if (!listing) return notFound();
  try {
    const share = await addShareLink(agent.id, new URL(req.url).searchParams.get("share") ?? "", (await req.json()).postUrl);
    return share ? Response.json({ share }) : Response.json({ error: "Олдсонгүй" }, { status: 404 });
  } catch (e) {
    if (e instanceof ShareError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// DELETE ?share=<id> → undo a share entered by mistake
export async function DELETE(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await ownListing(agent.id, (await params).id);
  if (!listing) return notFound();
  const id = new URL(req.url).searchParams.get("share") ?? "";
  return (await deleteShare(agent.id, id)) ? Response.json({ ok: true }) : Response.json({ error: "Олдсонгүй" }, { status: 404 });
}
