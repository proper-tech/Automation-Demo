"use client";

// Where listings go on Facebook, and what a waiting one is waiting for.
import { useCallback, useEffect, useState } from "react";
import type { PagePost } from "@/lib/autopostQueue";
import { timeOf } from "@/lib/format";
import { api, json } from "../bot/api";
import { Icon } from "../Icon";

export type Autopost = { pages: { id: string; name: string }[]; pageId: string | null; posts: PagePost[] };

const CONNECT = "/api/auth/login?next=facebook";
const POLL_MS = 4000;

// Reads the queue, and keeps reading while something is on its way.
export function useAutopost() {
  const [data, setData] = useState<Autopost | null>(null);
  const load = useCallback(() => api<Autopost>("/api/autopost").then(setData, () => undefined), []);
  useEffect(() => { load(); }, [load]);

  const moving = (data?.posts ?? []).filter((p) => p.state === "posting" || (p.state === "pending" && Date.parse(p.nextTryAt) < Date.now() + 5000));
  const key = moving.map((p) => p.listingId).join();
  useEffect(() => {
    if (!key) return;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [key, load]);
  return { data, load };
}

// The short word on a listing's card.
export function queueLabel(post: PagePost | undefined) {
  if (!post) return "Тавьж байна";
  if (post.state === "blocked" || post.state === "cancelled") return "Гараагүй байна";
  return post.attempts > 1 || post.error ? "Дахин оролдоно" : "Тавьж байна";
}

const WHY: Record<Exclude<PagePost["reason"], "">, string> = {
  no_page: "Facebook хуудас холбоогүй байна. Холбомогц би өөрөө тавина.",
  choose: "Та хэд хэдэн хуудас холбосон байна. Зараа аль хуудсандаа тавихаа сонгоно уу.",
  reconnect: "Facebook хуудас руу тань хандах эрх алга. Дахин холбоход бүх эрхийг зөвшөөрнө үү.",
  limited: "Facebook энэ хуудсанд пост хийхийг түр хязгаарласан. Хэдэн цагийн дараа дахин оролдоно уу.",
  duplicate: "Яг ийм пост хуудсанд тань саяхан гарсан гэж Facebook хариуллаа. Тайлбараа бага зэрэг өөрчлөөд дахин оролдоно уу.",
  rejected: "Facebook энэ постыг хүлээж авсангүй.",
  gave_up: "Хэд хэдэн удаа оролдсон ч Facebook-т тавьж чадсангүй.",
};

// Shown for a listing that is "ready" but not on Facebook yet.
export function QueueStatus({ listingId, autopost, onChange }: { listingId: string; autopost: Autopost; onChange: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const post = autopost.posts.find((p) => p.listingId === listingId);

  async function act(init: RequestInit) {
    setBusy(true);
    setErr("");
    try {
      await api("/api/autopost", init);
      await onChange();
    } catch (e) {
      setErr(e instanceof TypeError ? "Болсонгүй. Интернэтээ шалгаад дахин дарна уу." : (e as Error).message);
    }
    setBusy(false);
  }
  const retry = (text: string) => <button type="button" className="pill go" disabled={busy} onClick={() => act(json("POST", { listingId }))}>{text}</button>;

  const page = autopost.pages.find((p) => p.id === autopost.pageId);
  let text: string;
  let button: React.ReactNode = null;
  let bad = true;
  if (post?.state === "blocked" && post.reason) {
    text = WHY[post.reason];
    if (post.reason === "rejected" && post.error) text += ` Шалтгаан: ${post.error}`;
    button = post.reason === "no_page" || post.reason === "reconnect" ? <a className="pill go" href={CONNECT}>Facebook хуудсаа холбох</a>
      : post.reason === "choose" ? null
      : retry("Дахин оролдох");
  } else if (post?.state === "cancelled") {
    text = "Энэ зар Facebook-т гараагүй байна. Өмнө нь өөрөө тавьсан бол дахин бүү тавь.";
    button = retry("Facebook-т тавих");
  } else if (post?.state === "pending" && post.error) {
    text = `Facebook түр хариулсангүй. ${timeOf(post.nextTryAt)}-аас хойш би дахин оролдоно.`;
    button = retry("Одоо оролдох");
  } else {
    text = page ? `«${page.name}» хуудсанд тань тавьж байна…` : "Facebook-т тавьж байна…";
    bad = false;
  }
  return (
    <section className={bad ? "queue-status" : "queue-status moving"} role="status">
      <Icon name={bad ? "alert" : "clock"} size={24} />
      <p>{text}{err && <strong>{err}</strong>}</p>
      {button}
      {post?.reason === "choose" && autopost.pages.map((p) => (
        <button key={p.id} type="button" className="pill soft" disabled={busy} onClick={() => act(json("PATCH", { pageId: p.id }))}>{p.name}</button>
      ))}
    </section>
  );
}

// Which Page listings go to. A choice only when there is more than one.
export function PagePicker({ autopost, onChange }: { autopost: Autopost; onChange: () => Promise<void> }) {
  const [err, setErr] = useState(false);
  if (autopost.pages.length === 0) return <a className="band-link" href={CONNECT}><Icon name="plus" size={20} /> Facebook хуудсаа холбох</a>;
  if (autopost.pages.length === 1) return <p>Хуудас: {autopost.pages[0].name}</p>;
  return (
    <label className="page-pick">
      Зар тавих хуудас
      <select value={autopost.pageId ?? ""} onChange={(e) => {
        setErr(false);
        api("/api/autopost", json("PATCH", { pageId: e.target.value })).then(onChange).catch(() => setErr(true));
      }}>
        {!autopost.pageId && <option value="" disabled>Сонгоно уу</option>}
        {autopost.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {err && <span role="alert">Хадгалж чадсангүй. Дахин сонгоно уу.</span>}
    </label>
  );
}
