import { clientChats } from "@/lib/chats";
import { deleteClient, getClient, listViewings, updateClient } from "@/lib/crm";
import { listListings } from "@/lib/listings";
import { matchListings } from "@/lib/match";
import { requireAgent } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Үйлчлүүлэгч олдсонгүй" }, { status: 404 });

// GET → { client, matches: listings that fit, viewings, chats: what they and the bot wrote }
export async function GET(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const client = await getClient(agent.id, (await params).id);
  if (!client) return notFound();
  const listings = await listListings({ ownerId: agent.id });
  const viewings = (await listViewings(agent.id)).filter((v) => v.clientId === client.id);
  const titles = Object.fromEntries(listings.map((l) => [l.id, l.title]));
  return Response.json({ client, matches: matchListings(client, listings), viewings, titles, chats: await clientChats(agent.id, client.id, listings) });
}

// PATCH any client fields; { note: "..." } appends to the notes timeline.
export async function PATCH(req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const client = await updateClient(agent.id, (await params).id, await req.json());
    return client ? Response.json({ client }) : notFound();
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return (await deleteClient(agent.id, (await params).id)) ? Response.json({ ok: true }) : notFound();
}
