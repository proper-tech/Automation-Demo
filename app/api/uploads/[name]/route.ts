import { cardImage, contentType, readUpload } from "@/lib/uploads";

// Serves listing photos saved by the dashboard. ?card=1 gives a small JPEG for Messenger, which does not take every format.
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const body = await readUpload(name);
  if (!body) return new Response("Not found", { status: 404 });
  const card = new URL(req.url).searchParams.has("card") ? await cardImage(body) : null;
  return new Response(new Uint8Array(card ?? body), {
    headers: { "Content-Type": card ? "image/jpeg" : contentType(name), "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
