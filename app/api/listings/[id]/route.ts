import { existingUploads } from "@/lib/ai";
import {
  checkImages,
  deleteListing,
  getListing,
  MAX_IMAGES,
  sanitize,
  saveImages,
  updateListing,
} from "@/lib/listings";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "Зар олдсонгүй" }, { status: 404 });

export async function GET(_req: Request, { params }: Ctx) {
  const listing = await getListing((await params).id);
  return listing ? Response.json({ listing }) : notFound();
}

// PATCH application/json: any listing fields, e.g. { "status": "posted" } from the Facebook automation,
//   and optionally images: [upload names] to replace the photo list.
// PATCH multipart/form-data: fields + keepImages (JSON array of existing file names to keep) + images[] (new files).
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const current = await getListing(id);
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
    const patch = sanitize(fields);
    if ("title" in patch && !patch.title) {
      return Response.json({ error: "Гарчиг оруулна уу" }, { status: 400 });
    }
    const listing = await updateListing(id, patch, images);
    return listing ? Response.json({ listing }) : notFound();
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return (await deleteListing((await params).id)) ? Response.json({ ok: true }) : notFound();
}
