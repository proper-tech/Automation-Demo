import { enhancePhoto } from "@/lib/enhance";
import { ownedPhotos } from "@/lib/listings";
import { requireAgent } from "@/lib/session";

export const maxDuration = 60;

// POST { images: string[], listingId? } → { images: [{ from, to }] }
// Free: runs locally, no AI provider involved.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json();
    const names = await ownedPhotos(agent.id, body.images);
    if (names.length === 0) return Response.json({ error: "Зураг олдсонгүй" }, { status: 400 });
    const listingId = typeof body.listingId === "string" ? body.listingId : null;
    const images = [];
    for (const from of names.slice(0, 10)) images.push({ from, to: await enhancePhoto(agent.id, from, listingId) });
    return Response.json({ images });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
