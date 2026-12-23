import { isBot, recordOpen } from "@/lib/linkOpens";
import { getListing } from "@/lib/listings";
import { currentAgent } from "@/lib/session";

// POST (public) → counts one open of /p/{id}. Sent by the page itself, so link previews that only
// read the HTML never get here. Logged-in agents are not clients and are left out.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const skip = new Response(null, { status: 204 });
  if (isBot(req.headers.get("user-agent")) || (await currentAgent())) return skip;
  const listing = await getListing((await params).id);
  if (listing && listing.status !== "draft") await recordOpen(listing.id);
  return skip;
}
