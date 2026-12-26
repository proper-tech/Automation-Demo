import { branchReport } from "@/lib/branches";
import { tzOf } from "@/lib/period";
import { managedBranch, requireAgent } from "@/lib/session";

// GET ?tz= → results per agent and active listings of the caller's own branch.
// The branch comes from the session, never from the request.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const branchId = managedBranch(agent);
  if (!branchId) return Response.json({ error: "Энэ хуудас зөвхөн салбарын брокерт нээлттэй" }, { status: 403 });
  return Response.json(await branchReport(branchId, tzOf(req)));
}
