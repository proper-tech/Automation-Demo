import { promises as fs } from "fs";
import path from "path";
import { contentType, isUploadName, UPLOAD_DIR } from "@/lib/listings";

// Serves listing photos saved by the dashboard.
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isUploadName(name)) return new Response("Not found", { status: 404 });
  try {
    const body = await fs.readFile(path.join(UPLOAD_DIR, name));
    return new Response(body, {
      headers: { "Content-Type": contentType(name), "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
