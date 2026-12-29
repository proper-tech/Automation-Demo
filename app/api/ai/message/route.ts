import { AiSetupError, writeClientMessage } from "@/lib/ai";
import { appOrigin } from "@/lib/auth";
import { getClient } from "@/lib/crm";
import { getListing } from "@/lib/listings";
import { clientMessage, matchClients } from "@/lib/match";
import { requireAgent } from "@/lib/session";
import { NoCreditsError } from "@/lib/usage";

export const maxDuration = 60;

// POST { listingId, clientId } → { message, credits, cacheHit }. Nothing is sent: the agent reads and sends it.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = (await req.json().catch(() => null)) ?? {};
    const [listing, client] = await Promise.all([getListing(String(body.listingId)), getClient(agent.id, String(body.clientId))]);
    const match = listing?.ownerId === agent.id && client ? matchClients(listing, [client])[0] : undefined;
    if (!listing || !client || !match) return Response.json({ error: "Зар эсвэл үйлчлүүлэгч олдсонгүй" }, { status: 404 });
    const { text, ...rest } = await writeClientMessage(agent.id, listing, client, match.notes);
    return Response.json({ message: clientMessage(listing, client, `${appOrigin(req)}/p/${listing.id}`, agent.name, text), ...rest });
  } catch (e) {
    if (e instanceof NoCreditsError) return Response.json({ error: e.message }, { status: 402 });
    if (e instanceof AiSetupError) return Response.json({ error: e.message }, { status: 503 });
    console.error("message failed", e);
    return Response.json({ error: "AI мессеж бичиж чадсангүй. Түр хүлээгээд дахин оролдоно уу." }, { status: 500 });
  }
}
