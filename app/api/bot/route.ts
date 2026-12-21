import { activatePage, deactivatePage, syncMessengerProfile } from "@/lib/bot";
import { availableProviders, CHATBOT_CREDITS } from "@/lib/botAi";
import { configProblems, sanitizeConfig } from "@/lib/botConfig";
import { getPageForAgent, saveConfig, setActive } from "@/lib/fbPages";
import { errorResponse } from "@/lib/graph";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ error }, { status });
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
      problems: configProblems(page.config),
      providers: availableProviders(),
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
    const config = sanitizeConfig(body.config);
    const problems = configProblems(config);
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
      const problems = configProblems(page.config);
      if (problems.length > 0) return bad(problems[0]);
      if (page.config.aiEnabled && !Object.values(availableProviders()).some(Boolean)) {
        return bad("Серверт AI-ийн API түлхүүр тохируулаагүй байна. Админд хандана уу.");
      }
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
