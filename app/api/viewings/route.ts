import { createViewing, getClient, listViewings, updateClient } from "@/lib/crm";
import { getListing } from "@/lib/listings";
import { requireAgent } from "@/lib/session";

export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({ viewings: await listViewings(agent.id) });
}

// POST { listingId, clientId?, at, note? } — also moves the client to the "viewing" stage.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json();
    const listing = await getListing(String(body.listingId ?? ""));
    if (!listing || listing.ownerId !== agent.id) throw new Error("Аль байрыг үзүүлэхээ сонгоно уу");
    if (body.clientId && !(await getClient(agent.id, String(body.clientId)))) throw new Error("Үйлчлүүлэгч олдсонгүй");
    const viewing = await createViewing(agent.id, body);
    if (viewing.clientId) {
      const c = await getClient(agent.id, viewing.clientId);
      if (c && (c.stage === "new" || c.stage === "contacted")) await updateClient(agent.id, c.id, { stage: "viewing" });
    }
    return Response.json({ viewing }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
