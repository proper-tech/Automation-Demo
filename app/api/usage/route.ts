import { DESCRIBE_ESTIMATE, TEXT_MODEL } from "@/lib/ai";
import { CONFIRM_ABOVE, getUsage } from "@/lib/usage";

// GET → credit balance, this month's usage by feature, recent ledger rows and per-action prices.
export async function GET() {
  return Response.json({
    ...(await getUsage()),
    confirmAbove: CONFIRM_ABOVE,
    prices: { describe: DESCRIBE_ESTIMATE, enhance: 0 },
    model: TEXT_MODEL,
  });
}
