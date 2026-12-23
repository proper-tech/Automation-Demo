"use client";

import { useState } from "react";

type Comment = { id: string; message: string; at: string | null; author: string | null };
type Post = { id: string; message: string; at: string | null; url: string | null; comments: Comment[] };

const when = (t: string | null) =>
  t ? new Date(t).toLocaleString("mn-MN", { dateStyle: "medium", timeStyle: "short" }) : "";

// The Page's latest posts and the comments people left on them, read live from Facebook.
export function Activity({ pageId }: { pageId: string }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function load() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/bot/activity?pageId=${encodeURIComponent(pageId)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
      setPosts(data.posts);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="row">
        <h2 style={{ margin: 0 }}>Сүүлийн постууд ба сэтгэгдэл</h2>
        <div className="spacer" />
        <button className="ghost" onClick={load} disabled={busy}>
          {busy ? "Ачаалж байна…" : posts ? "Шинэчлэх" : "Харах"}
        </button>
      </div>
      <p className="muted small">Facebook-ээс шууд уншиж харуулна. Энд хадгалахгүй.</p>
      {err && <p className="err small">{err}</p>}
      {posts && posts.length === 0 && <p className="muted small">Нийтэлсэн пост алга.</p>}
      {posts && posts.length > 0 && (
        <ul className="act-posts">
          {posts.map((p) => (
            <li key={p.id}>
              <p className="act-text">{p.message || <em className="muted">(текстгүй пост)</em>}</p>
              <p className="muted small">
                {when(p.at)}
                {p.url && (
                  <>
                    {" · "}
                    <a href={p.url} target="_blank" rel="noreferrer">
                      Facebook дээр нээх
                    </a>
                  </>
                )}
              </p>
              {p.comments.length === 0 ? (
                <p className="muted small">Сэтгэгдэл алга.</p>
              ) : (
                <ul className="act-comments">
                  {p.comments.map((c) => (
                    <li key={c.id}>
                      <strong>{c.author ?? "Facebook хэрэглэгч"}</strong> <span className="muted small">{when(c.at)}</span>
                      <p className="act-text">{c.message || <em className="muted">(зураг эсвэл стикер)</em>}</p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
