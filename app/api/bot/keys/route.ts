import { deleteKey, getKey, listKeys, saveKey } from "@/lib/aiKeys";
import { listModels } from "@/lib/botAi";
import { isProvider } from "@/lib/botConfig";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const bad = (error: string, status = 400) => Response.json({ error }, { status });
const message = (e: unknown) => (e instanceof Error ? e.message : "Тодорхойгүй алдаа");

// GET            → this agent's saved AI keys (provider + last four characters only)
// GET ?provider  → chat models the saved key can use
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const provider = new URL(req.url).searchParams.get("provider");
  if (!provider) return Response.json({ keys: await listKeys(agent.id) });
  if (!isProvider(provider)) return bad("AI буруу байна");
  const key = await getKey(agent.id, provider);
  if (!key) return bad("Түлхүүр хадгалаагүй байна", 404);
  try {
    return Response.json({ models: await listModels(provider, key) });
  } catch (e) {
    return bad(message(e));
  }
}

// POST { provider, key } → check the key with the AI company, then store it encrypted
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = await req.json().catch(() => ({}));
  const key = typeof body.key === "string" ? body.key.trim() : "";
  if (!isProvider(body.provider)) return bad("AI буруу байна");
  if (!/^[\x21-\x7e]{10,300}$/.test(key)) return bad("Түлхүүрээ бүтнээр нь хуулж тавина уу");
  let models: string[];
  try {
    models = await listModels(body.provider, key);
  } catch (e) {
    return bad(message(e));
  }
  await saveKey(agent.id, body.provider, key);
  return Response.json({ models, keys: await listKeys(agent.id) });
}

// DELETE { provider } → forget the key
export async function DELETE(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const { provider } = await req.json().catch(() => ({}));
  if (!isProvider(provider)) return bad("AI буруу байна");
  await deleteKey(agent.id, provider);
  return Response.json({ keys: await listKeys(agent.id) });
}
