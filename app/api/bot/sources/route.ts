import { addFile, addGoogle, listSources, refreshAll, removeSource, SourceError } from "@/lib/botSources";
import { getPageForAgent } from "@/lib/fbPages";
import { errorResponse } from "@/lib/graph";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Runs fn for a Page this agent connected, then answers with the Page's current list of documents.
async function forPage(pageId: unknown, fn: (id: string) => Promise<void>) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const page = await getPageForAgent(agent.id, String(pageId ?? ""));
    if (!page) return Response.json({ error: "Хуудас олдсонгүй" }, { status: 404 });
    await fn(page.id);
    return Response.json({ sources: await listSources(page.id) });
  } catch (e) {
    if (e instanceof SourceError) return Response.json({ error: e.message }, { status: 400 });
    return errorResponse(e);
  }
}

// GET ?pageId → attached documents (without their text)
export async function GET(req: Request) {
  return forPage(new URL(req.url).searchParams.get("pageId"), async () => {});
}

// POST multipart { pageId, file } or JSON { pageId, url } (Google Docs / Sheets / Slides link)
export async function POST(req: Request) {
  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    return forPage(form?.get("pageId"), async (id) => {
      if (!(file instanceof File) || file.size === 0) throw new SourceError("Файлаа сонгоно уу.");
      await addFile(id, file);
    });
  }
  const body = await req.json().catch(() => ({}));
  return forPage(body.pageId, (id) => addGoogle(id, String(body.url ?? "")));
}

// PATCH { pageId } → read the Google documents again now
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  return forPage(body.pageId, refreshAll);
}

// DELETE { pageId, id }
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => ({}));
  return forPage(body.pageId, (id) => removeSource(id, String(body.id ?? "")));
}
