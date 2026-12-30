import { after } from "next/server";
import { existingUploads } from "@/lib/ai";
import { autopostLater } from "@/lib/autopost";
import {
  checkImages,
  createListing,
  deleteListing,
  getListing,
  MAX_IMAGES,
  sanitize,
  saveImages,
  updateListing,
} from "@/lib/listings";
import { caller, requireAgent, unauthorized } from "@/lib/session";

export const maxDuration = 60; // posting to Facebook goes on after the answer

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "Зар олдсонгүй" }, { status: 404 });

// The listing, if the caller may see it: its owner, or the Facebook automation.
async function visible(req: Request, id: string) {
  const who = await caller(req);
  if (!who) return { who: null, listing: null };
  const listing = await getListing(id);
  if (!listing || (who.agent && listing.ownerId !== who.agent.id)) return { who, listing: null };
  return { who, listing };
}

export async function GET(req: Request, { params }: Ctx) {
  const { who, listing } = await visible(req, (await params).id);
  if (!who) return unauthorized();
  return listing ? Response.json({ listing }) : notFound();
}

// PATCH application/json: any listing fields, e.g. { "status": "posted" } from the Facebook automation,
//   and optionally images: [upload names] to replace the photo list.
// PATCH multipart/form-data: fields + keepImages (JSON array of existing file names to keep) + images[] (new files).
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const { who, listing: current } = await visible(req, id);
    if (!who) return unauthorized();
    if (!current) return notFound();

    let fields: Record<string, unknown>;
    let images: string[] | undefined;
    if (req.headers.get("content-type")?.includes("application/json")) {
      fields = await req.json();
      // Full photo list as upload names (order = order on Facebook).
      if (Array.isArray(fields.images)) images = (await existingUploads(fields.images)).slice(0, MAX_IMAGES);
    } else {
      const form = await req.formData();
      fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
      const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
      let keep = current.images;
      if (typeof fields.keepImages === "string") {
        const asked = JSON.parse(fields.keepImages) as unknown;
        keep = Array.isArray(asked) ? current.images.filter((f) => asked.includes(f)) : current.images;
      }
      if (keep.length + files.length > MAX_IMAGES) {
        return Response.json({ error: `Хамгийн ихдээ ${MAX_IMAGES} зураг` }, { status: 400 });
      }
      const bad = checkImages(files);
      if (bad) return Response.json({ error: bad }, { status: 400 });
      images = [...keep, ...(await saveImages(files))];
    }
    // The automation may only change the status and say where the Page post is.
    const patch = who.automation
      ? sanitize(Object.fromEntries(["status", "pagePostUrl", "pagePostId"].filter((k) => k in fields).map((k) => [k, fields[k]])))
      : sanitize(fields);
    if (who.automation) images = undefined;
    if ("title" in patch && !patch.title) {
      return Response.json({ error: "Гарчиг оруулна уу" }, { status: 400 });
    }
    const listing = await updateListing(id, patch, images);
    if (listing?.status === "ready" && current.status !== "ready") after(autopostLater({ listingId: id }));
    return listing ? Response.json({ listing }) : notFound();
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/listings/{id} with { action: "duplicate" } → a new draft copy (without photos, so deleting one never removes the other's files).
export async function POST(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const src = await getListing((await params).id);
  if (!src || src.ownerId !== agent.id) return notFound();
  const body = await req.json().catch(() => ({}));
  if (body.action !== "duplicate") return Response.json({ error: "Unknown action" }, { status: 400 });
  const { id: _id, ownerId: _o, createdAt: _c, updatedAt: _u, images: _i, soldAt: _s, ...rest } = src;
  const copy = await createListing(agent.id, {
    ...rest, title: `${src.title} (хуулбар)`, status: "draft", postedAt: null, soldPrice: null, commissionPct: null,
  }, []);
  return Response.json({ listing: copy }, { status: 201 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await getListing((await params).id);
  if (!listing || listing.ownerId !== agent.id) return notFound();
  await deleteListing(listing.id);
  return Response.json({ ok: true });
}
