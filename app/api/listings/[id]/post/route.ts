import { getListing } from "@/lib/listings";
import { buildPostText } from "@/lib/postText";

// GET /api/listings/{id}/post → ready-to-publish Facebook post for one listing:
// { id, status, message, images: [absolute image URLs] }
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const listing = await getListing((await params).id);
  if (!listing) return Response.json({ error: "Зар олдсонгүй" }, { status: 404 });
  const origin = new URL(req.url).origin;
  return Response.json({
    id: listing.id,
    status: listing.status,
    message: buildPostText(listing),
    images: listing.images.map((f) => `${origin}/api/uploads/${f}`),
  });
}
