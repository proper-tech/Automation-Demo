import { publicFileUrl } from "@/lib/files";
import { getListing } from "@/lib/listings";
import { buildPostText } from "@/lib/postText";
import { caller, getAgent, unauthorized } from "@/lib/session";

// GET /api/listings/{id}/post → ready-to-publish Facebook post for one listing:
// { id, status, message, images: [absolute image URLs] }
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await caller(req);
  if (!who) return unauthorized();
  const listing = await getListing((await params).id);
  if (!listing || (who.agent && listing.ownerId !== who.agent.id)) {
    return Response.json({ error: "Зар олдсонгүй" }, { status: 404 });
  }
  // Contact details always come from the agent's current profile.
  const owner = who.agent ?? (await getAgent(listing.ownerId));
  const origin = new URL(req.url).origin;
  return Response.json({
    id: listing.id,
    status: listing.status,
    message: buildPostText({
      ...listing,
      agentName: owner?.name || listing.agentName,
      agentPhone: owner?.phone || listing.agentPhone,
    }),
    link: `${origin}/p/${listing.id}`,
    images: listing.images.map((f) => publicFileUrl(f) ?? `${origin}/api/uploads/${f}`),
  });
}
