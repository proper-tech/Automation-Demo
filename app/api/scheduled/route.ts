import { requireAgent } from "@/lib/session";
import { errorResponse, graphDelete, graphGet } from "@/lib/graph";

// POST { pageId, pageToken } → scheduled (not yet published) posts of the Page
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const { pageId, pageToken } = await req.json();
    if (!pageId || !pageToken) {
      return Response.json({ error: "Хуудас сонгоогүй байна" }, { status: 400 });
    }
    const data = await graphGet(`${pageId}/scheduled_posts`, pageToken, {
      fields: "id,message,scheduled_publish_time,full_picture,created_time",
      limit: "50",
    });
    return Response.json({ posts: data.data ?? [] });
  } catch (err) {
    return errorResponse(err);
  }
}

// DELETE { postId, pageToken } → cancel a scheduled post
export async function DELETE(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const { postId, pageToken } = await req.json();
    if (!postId || !pageToken) {
      return Response.json({ error: "postId шаардлагатай" }, { status: 400 });
    }
    await graphDelete(postId, pageToken);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
