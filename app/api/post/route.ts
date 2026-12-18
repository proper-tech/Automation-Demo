import { requireAgent } from "@/lib/session";
import {
  errorResponse,
  graphGet,
  graphPost,
  MAX_SCHEDULE_SEC,
  MIN_SCHEDULE_SEC,
} from "@/lib/graph";

export const maxDuration = 60;

const MAX_IMAGES = 10;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // Facebook photo limit is ~10MB

// POST multipart/form-data:
//   pageId, pageToken, message?, link?, scheduledAt? (unix seconds), images[] (files)
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const form = await req.formData();
    const pageId = String(form.get("pageId") || "");
    const pageToken = String(form.get("pageToken") || "");
    const message = String(form.get("message") || "").trim();
    const link = String(form.get("link") || "").trim();
    const scheduledRaw = String(form.get("scheduledAt") || "").trim();
    const images = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);

    if (!pageId || !pageToken) {
      return Response.json({ error: "Хуудас сонгоогүй байна" }, { status: 400 });
    }
    if (!message && !link && images.length === 0) {
      return Response.json({ error: "Текст, линк эсвэл зураг оруулна уу" }, { status: 400 });
    }
    if (images.length > MAX_IMAGES) {
      return Response.json({ error: `Хамгийн ихдээ ${MAX_IMAGES} зураг` }, { status: 400 });
    }
    for (const img of images) {
      if (!img.type.startsWith("image/")) {
        return Response.json({ error: `${img.name} зураг биш байна` }, { status: 400 });
      }
      if (img.size > MAX_IMAGE_BYTES) {
        return Response.json({ error: `${img.name} 10MB-аас том байна` }, { status: 400 });
      }
    }
    if (link) {
      try {
        const u = new URL(link);
        if (!/^https?:$/.test(u.protocol)) throw new Error();
      } catch {
        return Response.json({ error: "Линк буруу байна (https://... хэлбэртэй)" }, { status: 400 });
      }
    }

    // Scheduling
    let scheduledAt: number | null = null;
    if (scheduledRaw) {
      scheduledAt = Number(scheduledRaw);
      const now = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(scheduledAt)) {
        return Response.json({ error: "Хуваарийн огноо буруу" }, { status: 400 });
      }
      if (scheduledAt - now < MIN_SCHEDULE_SEC) {
        return Response.json(
          { error: "Хуваарьт пост одооноос дор хаяж 10 минутын дараа байх ёстой" },
          { status: 400 },
        );
      }
      if (scheduledAt - now > MAX_SCHEDULE_SEC) {
        return Response.json({ error: "Хуваарь 30 хоногоос хэтэрч болохгүй" }, { status: 400 });
      }
    }

    // 1) Upload images as unpublished photos (temporary=true is required for scheduled posts)
    const mediaIds: string[] = [];
    for (const img of images) {
      const fd = new FormData();
      fd.append("source", img, img.name);
      fd.append("published", "false");
      if (scheduledAt) fd.append("temporary", "true");
      const photo = await graphPost(`${pageId}/photos`, pageToken, fd);
      mediaIds.push(photo.id);
    }

    // 2) Create the feed post
    const body = new URLSearchParams();
    // With attached photos, Facebook ignores `link`, so we append it to the text instead.
    const text = images.length > 0 && link ? [message, link].filter(Boolean).join("\n\n") : message;
    if (text) body.set("message", text);
    if (link && images.length === 0) body.set("link", link);
    mediaIds.forEach((id, i) => body.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
    if (scheduledAt) {
      body.set("published", "false");
      body.set("scheduled_publish_time", String(scheduledAt));
    }

    const post = await graphPost(`${pageId}/feed`, pageToken, body);

    let permalink: string | undefined;
    if (!scheduledAt) {
      try {
        const info = await graphGet(post.id, pageToken, { fields: "permalink_url" });
        permalink = info.permalink_url;
      } catch {
        /* permalink is optional */
      }
    }

    return Response.json({ id: post.id, scheduled: Boolean(scheduledAt), permalink });
  } catch (err) {
    return errorResponse(err);
  }
}
