"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { timeOf } from "@/lib/format";
import { Robot } from "../components/Robot";
import { Icon } from "./Icon";
import { still } from "./ui";

export type DayData = { answers: { at: string; name: string; asked: string }[]; posts: { at: string; title: string }[] };
type Event = { at: string; hour: number; kind: "chat" | "post"; text: string };

const short = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const hourOf = (iso: string) => { const d = new Date(iso); return d.getHours() + d.getMinutes() / 60; };
const clock = (h: number) => { const m = Math.min(1439, Math.round(h * 60)); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

// One mark per event. Answers in the same half hour share a mark, so a busy hour stays readable.
function toEvents(d: DayData): Event[] {
  const slots = new Map<number, DayData["answers"]>();
  for (const a of d.answers) {
    const k = Math.floor(hourOf(a.at) * 2);
    slots.set(k, [...(slots.get(k) ?? []), a]);
  }
  const chats = [...slots.values()].map((list): Event => {
    const last = list.at(-1)!;
    const said = last.asked ? `${last.name}: «${short(last.asked)}»` : last.name;
    return { at: last.at, hour: hourOf(last.at), kind: "chat", text: list.length > 1 ? `${list.length} мессежид хариулсан. Сүүлд нь ${said}` : `${said} Би хариулсан.` };
  });
  const posts = d.posts.map((p): Event => ({ at: p.at, hour: hourOf(p.at), kind: "post", text: `«${short(p.title)}» зар Facebook-т гарсан.` }));
  return [...chats, ...posts].sort((a, b) => a.hour - b.hour);
}

export function hello() {
  const h = new Date().getHours();
  return h < 12 ? "Өглөөний мэнд" : h < 18 ? "Өдрийн мэнд" : "Оройн мэнд";
}

// The day so far as a picture: it plays once from midnight to now, and each answer or post appears at its hour.
export function Day({ data, botOn }: { data: DayData; botOn: boolean }) {
  const events = useMemo(() => toEvents(data), [data]);
  const total = data.answers.length + data.posts.length;
  const [now] = useState(() => hourOf(new Date().toISOString()));
  const [t, setT] = useState(now);
  const [picked, setPicked] = useState<number | null>(null);
  const scene = useRef<HTMLDivElement>(null);
  const run = useRef(0);

  const play = useCallback(() => {
    cancelAnimationFrame(run.current);
    setPicked(null);
    const follow = (h: number) => {
      const el = scene.current;
      if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth * h) / 24 - el.clientWidth * 0.6;
    };
    if (still() || !events.length) { setT(now); follow(now); return; }
    const start = performance.now();
    const step = (at: number) => {
      const p = Math.min(1, Math.max(0, (at - start) / 4500));
      setT(now * p);
      follow(now * p);
      if (p < 1) run.current = requestAnimationFrame(step);
    };
    run.current = requestAnimationFrame(step);
  }, [events, now]);

  useEffect(() => {
    play();
    return () => cancelAnimationFrame(run.current);
  }, [play]);

  const shown = events.filter((e) => e.hour <= t);
  const current = events[picked ?? shown.length - 1];

  return (
    <section className="band home">
      <div className="band-row">
        <h2>{total > 0 ? `Систем өнөөдөр таны оронд ${total} ажил хийлээ` : "Систем өнөөдөр юу хийсэн бэ"}</h2>
        <div className="speaks">
          <Robot size={76} />
          <p className="bubble-say"><span>
            {current ? <><strong>{timeOf(current.at)}</strong>{current.text}</>
              : total > 0 ? "Өнөөдөр юу хийснээ үзүүлье."
              : botOn ? "Өнөөдөр хараахан хүн бичээгүй байна. Бичмэгц нь би хариулна."
              : <>Чатботоо асаавал би таны оронд өдөр шөнөгүй хариулна. <Link href="/dashboard/bot">Чатбот руу очих</Link></>}
          </span></p>
        </div>
      </div>
      <div className="day-scroll" ref={scene}>
        <div className="day">
          <svg className="day-moon" width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><path d="M44 8a28 28 0 1 0 18 40A24 24 0 0 1 44 8z" fill="#fff1c2" /></svg>
          <span className="day-sun" />
          <span className="day-ahead" style={{ left: `${(t / 24) * 100}%` }} />
          {events.map((e, i) => e.hour <= t && (
            <button
              key={`${e.kind}${e.at}${i}`} type="button" className={`day-mark ${e.kind}`} aria-label={`${timeOf(e.at)} ${e.text}`}
              aria-pressed={e === current} style={{ left: `${(e.hour / 24) * 100}%`, top: [8, 38, 68][i % 3] }} onClick={() => setPicked(i)}
            >
              <Icon name={e.kind === "chat" ? "chat" : "send"} size={20} />
            </button>
          ))}
          <span className="day-now" style={{ left: `${(t / 24) * 100}%` }}><b className={t > 21 ? "flip" : ""}>{clock(t)}</b></span>
        </div>
      </div>
      {total > 0 && (
        <div className="day-legend">
          <span><Icon name="chat" size={22} /> Чатбот {data.answers.length} удаа хариулсан</span>
          <span className="post"><Icon name="send" size={22} /> {data.posts.length} зар Facebook-т гарсан</span>
          <button type="button" className="pill" onClick={play}><Icon name="replay" size={20} /> Өдрийг дахин үзэх</button>
        </div>
      )}
    </section>
  );
}
