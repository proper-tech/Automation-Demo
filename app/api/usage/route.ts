import { COMPARE_ESTIMATE, DESCRIBE_ESTIMATE, TEXT_MODEL } from "@/lib/ai";
import { CHATBOT_CREDITS } from "@/lib/botAi";
import { requireAgent } from "@/lib/session";
import { CONFIRM_ABOVE, getUsage } from "@/lib/usage";

// GET → credit balance, this month's usage by feature, recent ledger rows and per-action prices.
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  return Response.json({
    ...(await getUsage(agent.id)),
    confirmAbove: CONFIRM_ABOVE,
    prices: { describe: DESCRIBE_ESTIMATE, compare: COMPARE_ESTIMATE, enhance: 0, chatbot: CHATBOT_CREDITS },
    model: TEXT_MODEL,
  });
}
