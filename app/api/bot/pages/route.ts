import { deactivatePage } from "@/lib/bot";
import { configProblems } from "@/lib/botConfig";
import { getPageForAgent, listPages, removeMembership } from "@/lib/fbPages";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET → the Facebook Pages this agent connected for the chatbot. Tokens are never included.
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const pages = await listPages(agent.id);
  return Response.json({
    pages: pages.map((p) => ({
      id: p.id,
      name: p.name,
      pictureUrl: p.pictureUrl,
      active: p.active,
      lastError: p.lastError,
      ready: configProblems(p.config).length === 0,
    })),
  });
}

// DELETE { pageId } → disconnect a Page: stops its bot and removes the stored token, settings and chat history
export async function DELETE(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const { pageId } = await req.json().catch(() => ({}));
  if (!pageId) return Response.json({ error: "pageId шаардлагатай" }, { status: 400 });
  let page;
  try {
    page = await getPageForAgent(agent.id, String(pageId));
  } catch {
    page = null; // token unreadable; still allow removing the Page
  }
  if (page?.active && page.agentIds.length === 1) await deactivatePage(page).catch(() => {});
  const deleted = await removeMembership(agent.id, String(pageId));
  return Response.json({ ok: true, deleted });
}
