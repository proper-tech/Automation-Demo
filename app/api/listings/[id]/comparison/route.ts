import { AiNotConfiguredError, explainComparison } from "@/lib/ai";
import { addComparable, ComparableError, deleteComparable, listComparables, locateComparable } from "@/lib/comparables";
import { compare, hasResult } from "@/lib/comparison";
import { districtPrices } from "@/lib/districtPrices";
import { pointOrNull } from "@/lib/geo";
import { getListing, type Listing, updateListing } from "@/lib/listings";
import { requireAgent } from "@/lib/session";
import { NoCreditsError } from "@/lib/usage";

export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

async function own({ params }: Ctx): Promise<{ agentId: string; listing: Listing } | Response> {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const listing = await getListing((await params).id);
  if (!listing || listing.ownerId !== agent.id) return Response.json({ error: "Зар олдсонгүй" }, { status: 404 });
  return { agentId: agent.id, listing };
}

const comparisonOf = async (agentId: string, listing: Listing) =>
  compare(listing, await listComparables(agentId), await districtPrices());

// POST { place, price, areaSqm, url? } → add a similar listing nearby; returns { comparison, added: id }
export async function POST(req: Request, ctx: Ctx) {
  const o = await own(ctx);
  if (o instanceof Response) return o;
  try {
    const { id } = await addComparable(o.agentId, o.listing, await req.json());
    return Response.json({ comparison: await comparisonOf(o.agentId, o.listing), added: id }, { status: 201 });
  } catch (e) {
    if (e instanceof ComparableError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// PATCH ?item=<id> { location: { lat, lng } } → put a nearby listing on the map; without item, the listing itself. Returns { comparison }
export async function PATCH(req: Request, ctx: Ctx) {
  const o = await own(ctx);
  if (o instanceof Response) return o;
  const item = new URL(req.url).searchParams.get("item");
  try {
    const { location } = await req.json();
    let listing: Listing | null = o.listing;
    if (item) {
      if (!(await locateComparable(o.agentId, listing.id, item, location))) listing = null;
    } else {
      const point = pointOrNull(location);
      if (!point) throw new ComparableError("Газрын зураг дээр Монгол доторх цэг сонгоно уу");
      listing = await updateListing(listing.id, { location: point });
    }
    if (!listing) return Response.json({ error: "Олдсонгүй" }, { status: 404 });
    return Response.json({ comparison: await comparisonOf(o.agentId, listing) });
  } catch (e) {
    if (e instanceof ComparableError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// DELETE ?item=<id> → remove one; returns { comparison }
export async function DELETE(req: Request, ctx: Ctx) {
  const o = await own(ctx);
  if (o instanceof Response) return o;
  const ok = await deleteComparable(o.agentId, o.listing.id, new URL(req.url).searchParams.get("item") ?? "");
  if (!ok) return Response.json({ error: "Олдсонгүй" }, { status: 404 });
  return Response.json({ comparison: await comparisonOf(o.agentId, o.listing) });
}

// PUT → { explanation: { summary, advice }, credits, cacheHit }: the AI explains the comparison in words
export async function PUT(_req: Request, ctx: Ctx) {
  const o = await own(ctx);
  if (o instanceof Response) return o;
  try {
    const comparison = await comparisonOf(o.agentId, o.listing);
    if (!hasResult(comparison)) return Response.json({ error: "Харьцуулах мэдээлэл хүрэлцэхгүй байна" }, { status: 400 });
    return Response.json(await explainComparison(o.agentId, o.listing, comparison));
  } catch (e) {
    if (e instanceof NoCreditsError) return Response.json({ error: e.message }, { status: 402 });
    if (e instanceof AiNotConfiguredError) return Response.json({ error: e.message }, { status: 503 });
    console.error("compare failed", e);
    return Response.json({ error: "AI тайлбарлаж чадсангүй. Түр хүлээгээд дахин оролдоно уу." }, { status: 500 });
  }
}
