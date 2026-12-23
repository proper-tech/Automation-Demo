import { getPageForAgent } from "@/lib/fbPages";
import { errorResponse, graphGet } from "@/lib/graph";
import { requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

type GraphComment = { id: string; message?: string; created_time?: string; from?: { name?: string } };
type GraphPost = {
  id: string;
  message?: string;
  created_time?: string;
  permalink_url?: string;
  comments?: { data?: GraphComment[] };
};

// GET ?pageId → the Page's latest posts with their newest comments, read live from Facebook. Nothing is stored.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const page = await getPageForAgent(agent.id, new URL(req.url).searchParams.get("pageId") ?? "");
    if (!page) return Response.json({ error: "Хуудас олдсонгүй" }, { status: 404 });
    const data = await graphGet(`${page.id}/published_posts`, page.token, {
      fields:
        "id,message,created_time,permalink_url,comments.limit(5).order(reverse_chronological){id,message,created_time,from{name}}",
      limit: "5",
    });
    return Response.json({
      posts: ((data.data ?? []) as GraphPost[]).map((p) => ({
        id: p.id,
        message: p.message ?? "",
        at: p.created_time ?? null,
        url: p.permalink_url ?? null,
        comments: (p.comments?.data ?? []).map((c) => ({
          id: c.id,
          message: c.message ?? "",
          at: c.created_time ?? null,
          author: c.from?.name ?? null,
        })),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
