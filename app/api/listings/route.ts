import { after } from "next/server";
import { existingUploads } from "@/lib/ai";
import { autopostLater } from "@/lib/autopost";
import { checkImages, createListing, listListings, MAX_IMAGES, sanitize, saveImages } from "@/lib/listings";
import { caller, requireAgent, unauthorized } from "@/lib/session";

export const maxDuration = 60; // posting to Facebook goes on after the answer

// GET /api/listings?status=ready&q=...  → { listings: Listing[] }
// An agent gets only their own listings. The Facebook automation (Authorization: Bearer
// AUTOMATION_API_KEY) gets every agent's, and can poll ?status=ready for finished ones.
export async function GET(req: Request) {
  const who = await caller(req);
  if (!who) return unauthorized();
  const url = new URL(req.url);
  const listings = await listListings({
    ownerId: who.agent?.id,
    status: url.searchParams.get("status") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
  });
  return Response.json({ listings });
}

// POST application/json: listing fields + images (names returned by POST /api/uploads),
// or multipart/form-data: listing fields + images[] (files).
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    let fields: Record<string, unknown>;
    let files: File[] = [];
    if (req.headers.get("content-type")?.includes("application/json")) {
      fields = await req.json();
    } else {
      const form = await req.formData();
      fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
      files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    }
    const input = sanitize(fields);
    if (!input.title) return Response.json({ error: "Гарчиг оруулна уу" }, { status: 400 });
    if (files.length > MAX_IMAGES) {
      return Response.json({ error: `Хамгийн ихдээ ${MAX_IMAGES} зураг` }, { status: 400 });
    }
    const bad = checkImages(files);
    if (bad) return Response.json({ error: bad }, { status: 400 });
    input.agentName ||= agent.name;
    input.agentPhone ||= agent.phone;

    const uploaded = await existingUploads(fields.images);
    const images = [...uploaded, ...(await saveImages(files))].slice(0, MAX_IMAGES);
    const listing = await createListing(agent.id, input, images);
    if (listing.status === "ready") after(autopostLater({ listingId: listing.id }));
    return Response.json({ listing }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
