import { AiSetupError, readListing } from "@/lib/ai";
import { requireAgent } from "@/lib/session";
import { NoCreditsError } from "@/lib/usage";

export const maxDuration = 60;

// POST { text } → { filled: the listing fields found in it, credits, cacheHit }. Nothing is saved.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json().catch(() => null);
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 3000) : "";
    if (!text) return Response.json({ error: "Байрныхаа тухай ярих эсвэл бичнэ үү" }, { status: 400 });
    return Response.json(await readListing(agent.id, text));
  } catch (e) {
    if (e instanceof NoCreditsError) return Response.json({ error: e.message }, { status: 402 });
    if (e instanceof AiSetupError) return Response.json({ error: e.message }, { status: 503 });
    console.error("fill failed", e);
    return Response.json({ error: "AI бөглөж чадсангүй. Түр хүлээгээд дахин оролдоно уу." }, { status: 500 });
  }
}
