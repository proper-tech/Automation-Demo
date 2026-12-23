import { listKeys } from "@/lib/aiKeys";
import { activatePage, deactivatePage, syncMessengerProfile, withKeyOwner } from "@/lib/bot";
import { availableProviders, CHATBOT_CREDITS, resolveAi } from "@/lib/botAi";
import { BotConfig, configProblems, sanitizeConfig } from "@/lib/botConfig";
import { hasSources } from "@/lib/botSources";
import { getPageForAgent, PageRecord, saveConfig, setActive } from "@/lib/fbPages";
import { errorResponse } from "@/lib/graph";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ error }, { status });
// Problems in the settings themselves, plus a missing AI key.
async function allProblems(config: BotConfig, page: PageRecord) {
  const problems = configProblems(config, await hasSources(page.id));
  if (config.aiEnabled && problems.length === 0) {
    await resolveAi(config, page.agentIds).catch((e) => problems.push(`${(e as Error).message}.`));
  }
  return problems;
}
const NOT_FOUND = "Хуудас олдсонгүй. Facebook хуудсаа дахин холбоно уу.";

// GET ?pageId → this Page's chatbot settings
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const pageId = new URL(req.url).searchParams.get("pageId");
    if (!pageId) return bad("pageId шаардлагатай");
    const page = await getPageForAgent(agent.id, pageId);
    if (!page) return bad(NOT_FOUND, 404);
    return Response.json({
      config: page.config,
      active: page.active,
      lastError: page.lastError,
      problems: await allProblems(page.config, page),
      providers: availableProviders(),
      keys: await listKeys(agent.id),
      creditsPerReply: CHATBOT_CREDITS,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

// PUT { pageId, config } → save settings; a running bot's Messenger menu is updated at once
export async function PUT(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json();
    if (!body?.pageId) return bad("pageId шаардлагатай");
    const page = await getPageForAgent(agent.id, String(body.pageId));
    if (!page) return bad(NOT_FOUND, 404);
    const config = await withKeyOwner(sanitizeConfig(body.config), page.config, agent.id);
    const problems = await allProblems(config, page);
    if (page.active && problems.length > 0) {
      return bad(`Бот ажиллаж байгаа тул хадгалах боломжгүй: ${problems[0]}`);
    }
    await saveConfig(page.id, config);
    if (page.active) await syncMessengerProfile({ ...page, config });
    return Response.json({ config, problems });
  } catch (err) {
    return errorResponse(err);
  }
}

// POST { pageId, action: "activate" | "deactivate" } → turn the bot on or off for this Page
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const body = await req.json();
    if (!body?.pageId) return bad("pageId шаардлагатай");
    const page = await getPageForAgent(agent.id, String(body.pageId));
    if (!page) return bad(NOT_FOUND, 404);

    if (body.action === "activate") {
      const problems = await allProblems(page.config, page);
      if (problems.length > 0) return bad(problems[0]);
      await activatePage(page);
      await setActive(page.id, true);
      return Response.json({ active: true });
    }
    if (body.action === "deactivate") {
      await deactivatePage(page);
      await setActive(page.id, false);
      return Response.json({ active: false });
    }
    return bad("action буруу байна");
  } catch (err) {
    return errorResponse(err);
  }
}
