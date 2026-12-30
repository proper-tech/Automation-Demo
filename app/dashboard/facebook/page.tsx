"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Listing } from "@/lib/listings";
import { dateTime, moneyShort } from "@/lib/format";
import { buildPostText } from "@/lib/postText";
import type { Group, Share } from "@/lib/sharing";
import { Robot } from "../../components/Robot";
import { useAgent } from "../AgentContext";
import { api } from "../bot/api";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { WhoSuits } from "../listings/WhoSuits";
import { ReminderSetting } from "../ShareReminder";
import { Face, Photo } from "../ui";
import { PagePicker, queueLabel, QueueStatus, useAutopost } from "./Autopost";

type Comment = { id: string; message: string; at: string | null; author: string | null };
type FbPost = { id: string; message: string; at: string | null; url: string | null; likes: number | null; commentCount: number | null; comments: Comment[] };

const RESHARE_MS = 7 * 86_400_000; // the same week as on the share screen (lib/sharing.ts)

// The post on the Page that belongs to a listing: by its saved link, otherwise by the title in its text.
function findPost(posts: FbPost[], l: Listing) {
  const tail = (s: string | null | undefined) => s?.match(/(\d{6,})\D*$/)?.[1];
  const saved = tail(l.pagePostUrl);
  return posts.find((p) => (saved && (tail(p.id) === saved || tail(p.url) === saved)) || (p.url && p.url === l.pagePostUrl))
    ?? posts.find((p) => l.title.length > 5 && p.message.includes(l.title));
}

export default function FacebookPage() {
  const agent = useAgent();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [err, setErr] = useState("");
  const [picked, setPicked] = useState("");
  const [fresh, setFresh] = useState("");
  const [sharing, setSharing] = useState<{ id: string; groups: Group[]; shares: Share[] } | null>(null);
  // null while it loads; "none": no Page connected; "failed": Facebook did not answer.
  const [posts, setPosts] = useState<FbPost[] | "none" | "failed" | null>(null);

  const loadListings = () => api<{ listings: Listing[] }>("/api/listings").then((d) => setListings(d.listings));
  const { data: autopost, load: loadAutopost } = useAutopost();
  // A listing that is no longer in the queue has gone out since the list was read.
  useEffect(() => {
    if (autopost && listings?.some((x) => x.status === "ready" && !postOf(x.id))) loadListings().catch(() => undefined);
  }, [autopost]);
  const postOf = (listingId: string) => autopost?.posts.find((p) => p.listingId === listingId);

  useEffect(() => {
    const isNew = new URLSearchParams(window.location.search).get("new") ?? "";
    setFresh(isNew);
    setPicked(isNew);
    loadListings()
      .catch((e) => setErr(e instanceof TypeError ? "Ачаалж чадсангүй. Интернэтээ шалгаад дахин нээнэ үү." : (e as Error).message));
    api<{ pages: { id: string }[] }>("/api/bot/pages")
      .then(async ({ pages }) => {
        if (!pages.length) return setPosts("none");
        const all = await Promise.allSettled(pages.map((p) => api<{ posts: FbPost[] }>(`/api/bot/activity?pageId=${encodeURIComponent(p.id)}`)));
        const ok = all.flatMap((r) => (r.status === "fulfilled" ? r.value.posts : []));
        setPosts(all.some((r) => r.status === "fulfilled") ? ok : "failed");
      })
      .catch(() => setPosts("failed"));
  }, []);

  const queue = (listings ?? []).filter((l) => l.status === "ready");
  const out = (listings ?? []).filter((l) => l.status === "posted").sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  const cards = [...queue, ...out];
  const l = cards.find((x) => x.id === picked) ?? out[0] ?? cards[0];
  const id = l?.id;

  useEffect(() => {
    if (!id) return;
    let stale = false;
    api<{ groups: Group[]; shares: Share[] }>(`/api/listings/${id}/shares`)
      .then((d) => !stale && setSharing({ id, ...d }))
      .catch(() => undefined);
    return () => { stale = true; };
  }, [id]);

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!listings) return <Loading rows={3} />;

  const stuck = queue.filter((x) => ["blocked", "cancelled"].includes(postOf(x.id)?.state ?? "")).length;
  const waiting = queue.length - stuck;
  const post = l && Array.isArray(posts) ? findPost(posts, l) : undefined;
  const link = l?.pagePostUrl || post?.url;
  const shared = sharing?.id === id ? sharing : null;
  const recent = new Set(shared?.shares.filter((s) => Date.now() - new Date(s.sharedAt).getTime() < RESHARE_MS).map((s) => s.groupId));
  const doneGroups = shared?.groups.filter((g) => recent.has(g.id)).length ?? 0;
  const text = l ? buildPostText({ ...l, agentName: l.agentName || agent?.name || "", agentPhone: l.agentPhone || agent?.phone || "" }) : "";

  return (
    <div className="screen">
      <section className="band fb">
        <div className="band-row">
          <div>
            <h1>{!cards.length ? "Зараа оруулбал би Facebook-т тавина" : out.length ? `${out.length} зар тань Facebook-т байна` : "Зар тань Facebook-т гарах гэж байна"}</h1>
            <p>{stuck ? `${stuck} зар гараагүй байна. Доороос шалтгааныг нь харна уу.` : waiting ? `Дахиад ${waiting} зар дараалалд байна. Би өөрөө тавина.` : "«Нийтлэх» дарсан зарыг би өөрөө тавина."}</p>
          </div>
          <div className="band-side">
            {autopost && <PagePicker autopost={autopost} onChange={loadAutopost} />}
            <Link className="band-link" href="/dashboard/facebook/manual"><Icon name="edit" size={20} /> Зараас бусад пост бичих</Link>
          </div>
        </div>
      </section>
      {!l ? (
        <div className="screen-body">
          <div className="rest"><Robot size={92} /><p>Зураг, дүүрэг, үнэ гурвыг оруулахад пост бэлэн болно.</p></div>
          <Link className="pill go" href="/dashboard/listings/new">Шинэ зар оруулах</Link>
        </div>
      ) : (
        <div className="screen-body">
          <div className="posts">
            {cards.map((x) => (
              <button key={x.id} type="button" className={x.id === fresh ? "post-card fresh" : "post-card"} aria-pressed={x === l} onClick={() => setPicked(x.id)}>
                <Photo name={x.images[0]} />
                <span>
                  <strong>{x.title}</strong>
                  <span>{moneyShort(x.price, x.currency)}</span>
                  <small><Icon name={x.status === "ready" ? "clock" : "check"} size={18} /> {x.status === "ready" ? (autopost ? queueLabel(postOf(x.id)) : "Дараалалд") : x.postedAt ? dateTime(x.postedAt) : "Нийтэлсэн"}</small>
                </span>
              </button>
            ))}
          </div>
          {l.status === "ready" && autopost && <QueueStatus key={l.id} listingId={l.id} autopost={autopost} onChange={loadAutopost} />}
          <WhoSuits id={l.id} />
          <div className="post-cols">
            <article className="fb-post">
              <header><Face name={agent?.name ?? "А"} size={44} /><p><strong>{agent?.name}</strong>{l.status === "ready" ? "Хараахан гараагүй" : l.postedAt ? dateTime(l.postedAt) : ""}</p></header>
              <details>
                <summary><span className="fb-text">{text}</span><b>Бүтнээр нь унших</b></summary>
              </details>
              {l.images[0] && <Photo name={l.images[0]} />}
              <footer>
                {post?.likes != null && <span><i><Icon name="like" size={16} /></i>{post.likes}</span>}
                {post?.commentCount != null && <span>{post.commentCount} сэтгэгдэл</span>}
                {link ? <a href={link} target="_blank" rel="noreferrer">Facebook дээр нээх</a> : <Link href={`/dashboard/listings/${l.id}`}>Зараа засах</Link>}
              </footer>
            </article>
            <section>
              <h2 className="h2">Сэтгэгдэл</h2>
              {post?.comments.map((c) => (
                <p key={c.id} className="comment"><strong>{c.author ?? "Facebook хэрэглэгч"}</strong>{c.message || "Зураг эсвэл стикер"}</p>
              ))}
              {!post?.comments.length && (
                <p className="quiet">
                  {l.status === "ready" ? "Пост гармагц сэтгэгдэл энд орж ирнэ."
                    : posts === null ? "Facebook-ээс уншиж байна…"
                    : posts === "none" ? <>Facebook хуудсаа холбовол сэтгэгдэл энд харагдана. <Link href="/dashboard/bot/settings">Холбох</Link></>
                    : posts === "failed" ? "Facebook-ээс уншиж чадсангүй. Дараа дахин нээж үзнэ үү."
                    : post ? "Энэ постод сэтгэгдэл хараахан алга."
                    : "Энэ пост таны холбосон хуудасны сүүлийн постуудад алга."}
                </p>
              )}
            </section>
            <section>
              <h2 className="h2">Группт тавих {shared && shared.groups.length > 0 && `${doneGroups}/${shared.groups.length}`}</h2>
              <p className="quiet">Үүнийг та өөрөө тавина. Текст, зураг бэлэн.</p>
              <ul className="group-list">
                {shared?.groups.map((g) => (
                  <li key={g.id}>
                    <Link href={`/dashboard/listings/${l.id}/share`} className={recent.has(g.id) ? "done" : ""}>
                      <span>{g.name}</span>
                      {recent.has(g.id) ? <i><Icon name="check" size={22} /><span className="sr-only">Тавьсан</span></i> : <b>Тавих</b>}
                    </Link>
                  </li>
                ))}
              </ul>
              {shared && <Link className="add-group" href="/dashboard/groups"><Icon name="plus" size={20} /> {shared.groups.length ? "Групп нэмэх, засах" : "Эхний группээ нэмэх"}</Link>}
              {shared && shared.groups.length > 0 && <ReminderSetting />}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
