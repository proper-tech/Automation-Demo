import { checkImages, MAX_IMAGES, saveImages } from "@/lib/listings";
import { requireAgent } from "@/lib/session";

// POST multipart/form-data with images[] → { names: string[] }
// The listing form uploads photos as soon as they are picked, so they can be enhanced
// or read by AI before the listing is saved.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const form = await req.formData();
    const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) return Response.json({ error: "Зураг сонгоогүй байна" }, { status: 400 });
    if (files.length > MAX_IMAGES) {
      return Response.json({ error: `Хамгийн ихдээ ${MAX_IMAGES} зураг` }, { status: 400 });
    }
    const bad = checkImages(files);
    if (bad) return Response.json({ error: bad }, { status: 400 });
    return Response.json({ names: await saveImages(agent.id, files) }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
