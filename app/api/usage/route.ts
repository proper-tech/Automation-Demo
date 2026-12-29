import { COMPARE_ESTIMATE, DESCRIBE_ESTIMATE, FILL_ESTIMATE, MESSAGE_ESTIMATE } from "@/lib/ai";
import { CHATBOT_CREDITS, resolveAgentAi } from "@/lib/botAi";
import { PROVIDERS } from "@/lib/botConfig";
import { requireAgent } from "@/lib/session";
import { CONFIRM_ABOVE, getUsage } from "@/lib/usage";

// GET → credit balance, this month's usage by feature, recent ledger rows and per-action prices.
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const ai = await resolveAgentAi(agent.id);
  return Response.json({
    ...(await getUsage(agent.id)),
    confirmAbove: CONFIRM_ABOVE,
    prices: { describe: ai?.own ? 0 : DESCRIBE_ESTIMATE, compare: ai?.own ? 0 : COMPARE_ESTIMATE, enhance: 0, fill: ai?.own ? 0 : FILL_ESTIMATE, message: ai?.own ? 0 : MESSAGE_ESTIMATE, chatbot: ai?.own ? 0 : CHATBOT_CREDITS },
    // Set when the agent's own key answers: its provider bills them, no credits are used.
    ownAi: ai?.own ? PROVIDERS.find((p) => p.id === ai.provider)?.name : null,
  });
}
