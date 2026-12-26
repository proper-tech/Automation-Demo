import { appOrigin } from "@/lib/auth";
import { botAnswer, withKeyOwner } from "@/lib/bot";
import { sanitizeConfig } from "@/lib/botConfig";
import { hasSources } from "@/lib/botSources";
import { getPageForAgent } from "@/lib/fbPages";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST { pageId, config, text } → { reply, cards }: the bot's answer with these (possibly unsaved) settings.
// Nothing is sent to Facebook. Costs the same as a real reply.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 500) : "";
  if (!text) return Response.json({ error: "Асуултаа бичнэ үү" }, { status: 400 });
  try {
    const page = await getPageForAgent(agent.id, String(body.pageId ?? ""));
    if (!page) return Response.json({ error: "Хуудас олдсонгүй" }, { status: 404 });
    const config = await withKeyOwner(sanitizeConfig(body.config), page.config, agent.id);
    if (!config.knowledge && !(await hasSources(page.id))) {
      return Response.json({ error: "Эхлээд бизнесийнхээ мэдээллийг бичих эсвэл файл хавсаргана уу" }, { status: 400 });
    }
    const a = await botAnswer({ ...page, config }, agent.id, [], text, appOrigin(req));
    return Response.json({ reply: a.intro || a.text || config.aiFallback, cards: a.cards });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Тодорхойгүй алдаа" }, { status: 400 });
  }
}
