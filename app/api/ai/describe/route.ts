import { AiNotConfiguredError, existingUploads, writeDescription } from "@/lib/ai";
import { sanitize } from "@/lib/listings";
import { NoCreditsError } from "@/lib/usage";

export const maxDuration = 60;

// POST { listing fields..., images: string[], listingId? } → { draft: { title, description, features }, credits, cacheHit }
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const listing = sanitize(body);
    const images = await existingUploads(body.images);
    const listingId = typeof body.listingId === "string" ? body.listingId : null;
    return Response.json(await writeDescription(listing, images, listingId));
  } catch (e) {
    if (e instanceof NoCreditsError) return Response.json({ error: e.message }, { status: 402 });
    if (e instanceof AiNotConfiguredError) return Response.json({ error: e.message }, { status: 503 });
    console.error("describe failed", e);
    return Response.json({ error: "AI тайлбар бичиж чадсангүй. Түр хүлээгээд дахин оролдоно уу." }, { status: 500 });
  }
}
