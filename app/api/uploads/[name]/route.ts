import { contentType, readUpload } from "@/lib/uploads";

// Serves listing photos saved by the dashboard.
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const body = await readUpload(name);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": contentType(name), "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
