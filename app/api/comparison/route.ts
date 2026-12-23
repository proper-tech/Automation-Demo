import { listComparables } from "@/lib/comparables";
import { compare } from "@/lib/comparison";
import { districtPrices } from "@/lib/districtPrices";
import { listListings } from "@/lib/listings";
import { requireAgent } from "@/lib/session";
import { shareable } from "@/lib/sharing";

// GET → { rows }: price comparison for each active listing. Separate from /api/listing-progress
// because reading new official prices can take a few seconds.
export async function GET() {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const [listings, comparables, prices] = await Promise.all([
    listListings({ ownerId: agent.id }), listComparables(agent.id), districtPrices(),
  ]);
  return Response.json({ rows: listings.filter(shareable).map((l) => compare(l, comparables, prices)) });
}
