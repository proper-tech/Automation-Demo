import { branchReport } from "@/lib/branches";
import { tzOf } from "@/lib/period";
import { sampleReport } from "@/lib/sampleBranch";
import { hasSamples } from "@/lib/samples";
import { managedBranch, requireAgent, roleOf } from "@/lib/session";

// GET ?tz= → results per agent and active listings of the caller's own branch.
// The branch comes from the session, never from the request.
// While a broker or an admin has samples loaded, this is the made-up branch instead of their own.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  if (roleOf(agent) !== "agent" && (await hasSamples(agent.id))) return Response.json(sampleReport(tzOf(req)));
  const branchId = managedBranch(agent);
  if (!branchId) return Response.json({ error: "Энэ хуудас зөвхөн салбарын брокерт нээлттэй" }, { status: 403 });
  return Response.json(await branchReport(branchId, tzOf(req)));
}
