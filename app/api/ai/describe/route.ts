import { AiNotConfiguredError, writeDescription } from "@/lib/ai";
import { ownedPhotos, sanitize } from "@/lib/listings";
import { requireAgent } from "@/lib/session";
import { NoCreditsError } from "@/lib/usage";

export const maxDuration = 60;

// POST { listing fields..., images: string[], listingId? } → { draft: { title, description, features }, credits, cacheHit }
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const listing = sanitize(body);
    const images = await ownedPhotos(agent.id, body.images);
    const listingId = typeof body.listingId === "string" ? body.listingId : null;
    return Response.json(await writeDescription(agent.id, listing, images, listingId));
  } catch (e) {
    if (e instanceof NoCreditsError) return Response.json({ error: e.message }, { status: 402 });
    if (e instanceof AiNotConfiguredError) return Response.json({ error: e.message }, { status: 503 });
    console.error("describe failed", e);
    return Response.json({ error: "AI тайлбар бичиж чадсангүй. Түр хүлээгээд дахин оролдоно уу." }, { status: 500 });
  }
}
