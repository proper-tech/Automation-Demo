import { getFile, publicFileUrl } from "@/lib/files";
import { contentType, isUploadName } from "@/lib/listings";

// Serves listing photos saved by the dashboard. With Supabase Storage configured this
// redirects to the photo's public address, so the photo is served by Supabase's CDN.
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isUploadName(name)) return new Response("Not found", { status: 404 });
  const url = publicFileUrl(name);
  if (url) {
    return new Response(null, {
      status: 308,
      headers: { Location: url, "Cache-Control": "public, max-age=31536000, immutable" },
    });
  }
  const body = await getFile(name);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": contentType(name), "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
