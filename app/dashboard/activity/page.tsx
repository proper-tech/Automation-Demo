"use client";

import Link from "next/link";
import { useState } from "react";
import type { ActivityItem, ActivityKind } from "@/lib/insights";
import { dayLabel, timeOf } from "@/lib/format";
import { Icon, type IconName } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";

const KINDS: { key: ActivityKind; label: string; icon: IconName }[] = [
  { key: "listing", label: "Шинэ зар", icon: "building" },
  { key: "facebook", label: "Facebook пост", icon: "send" },
  { key: "client", label: "Үйлчлүүлэгч", icon: "users" },
  { key: "viewing", label: "Үзлэг", icon: "calendar" },
  { key: "deal", label: "Гэрээ", icon: "money" },
  { key: "task", label: "Ажил", icon: "todo" },
];
const ICON = Object.fromEntries(KINDS.map((k) => [k.key, k.icon])) as Record<ActivityKind, IconName>;
const STEP = 30;

export default function ActivityPage() {
  const { data, err } = useLoad<{ items: ActivityItem[] }>("/api/activity");
  const [kind, setKind] = useState<ActivityKind | "">("");
  const [shown, setShown] = useState(STEP);

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} narrow />;

  const items = data.items.filter((i) => !kind || i.kind === kind);
  const days: { day: string; items: ActivityItem[] }[] = [];
  for (const i of items.slice(0, shown)) {
    const day = dayLabel(i.at);
    if (days.at(-1)?.day === day) days.at(-1)!.items.push(i);
    else days.push({ day, items: [i] });
  }
  const choose = (k: ActivityKind | "") => { setKind(k); setShown(STEP); };

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>Сүүлийн үйлдлүүд</h1>
          <p className="muted">Таны хийсэн бүх зүйл, шинэ нь дээрээ.</p>
        </div>
      </header>

      {data.items.length === 0 ? (
        <div className="card empty">
          <span className="empty-icon"><Icon name="clock" size={28} /></span>
          <h2>Одоохондоо юу ч алга</h2>
          <p className="muted">Зар оруулах, үйлчлүүлэгч нэмэх бүрд энд бүртгэгдэнэ.</p>
          <Link href="/dashboard/listings/new" className="btn primary"><Icon name="plus" /> Шинэ зар оруулах</Link>
        </div>
      ) : (
        <>
          <div className="seg feed-filter">
            <button className={kind === "" ? "on" : ""} aria-pressed={kind === ""} onClick={() => choose("")}>Бүгд</button>
            {KINDS.filter((k) => data.items.some((i) => i.kind === k.key)).map((k) => (
              <button key={k.key} className={kind === k.key ? "on" : ""} aria-pressed={kind === k.key} onClick={() => choose(k.key)}>{k.label}</button>
            ))}
          </div>
          {days.map((d) => (
            <section key={d.day} className="card">
              <div className="card-head"><h2>{d.day}</h2></div>
              <ul className="feed">
                {d.items.map((i, n) => {
                  const inner = (
                    <>
                      <span className="feed-icon"><Icon name={ICON[i.kind]} /></span>
                      <span className="feed-text"><strong>{i.text}</strong><span className="muted">{i.detail}</span></span>
                      <span className="muted small">{timeOf(i.at)}</span>
                    </>
                  );
                  return (
                    <li key={`${i.at}-${n}`}>
                      {i.href.startsWith("/") ? <Link href={i.href}>{inner}</Link> : <a href={i.href} target="_blank" rel="noreferrer">{inner}</a>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {items.length > shown && <button className="btn ghost" onClick={() => setShown((s) => s + STEP)}>Өмнөхийг үзэх</button>}
        </>
      )}
    </div>
  );
}
