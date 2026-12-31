"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Earned, KpiMonth } from "@/lib/kpi";
import { KPI, pointsFor, type KpiKey } from "@/lib/kpiParts";
import { dayLabel, moneyShort } from "@/lib/format";
import { Icon } from "../Icon";
import { still } from "../ui";

type Part = (typeof KPI)[number];

// The building is one picture rendered twice, with every window dark (kpi-tower.webp) and with every window lit
// (kpi-tower-lit.webp). One window is one point, five to a floor, and the lit picture shows only through the points earned.
// The sizes below are where the renderer put things, in pixels of the picture.
const PIC = { w: 851, h: 1700 };
const LEFT = 92, BAY = 147.36, TOP = 139.2, ROW = 69.59, GAP = 18.7;
const PENTHOUSE = { x: 100, y: 40, w: 660, h: 99 };

const FLOORS = KPI.map((k, i) => {
  const before = KPI.slice(0, i).reduce((n, x) => n + x.max / 5, 0);
  return { k, y: TOP + before * ROW + i * GAP, h: (k.max / 5) * ROW };
});
const pct = (n: number, of = PIC.h) => `${(n / of) * 100}%`;
const spot = (k: KpiKey, i: number) => ({ x: LEFT + (i % 5) * BAY, y: FLOORS.find((f) => f.k.key === k)!.y + Math.floor(i / 5) * ROW });

// Windows that go together: those one result lit, or those the next result would light. `items` is empty for dark ones.
type Step = { from: number; to: number; items: Earned[]; left: number };

function stepsOf(k: Part, m: KpiMonth): Step[] {
  const { points, target, value } = m.parts[k.key];
  const steps: Step[] = [];
  let sum = 0;
  let items: Earned[] = [];
  let lit = 0;
  for (const e of m.earned[k.key]) {
    sum += e.size;
    items.push(e);
    const now = Math.min(points, pointsFor(k.max, sum, target));
    if (now === lit) continue; // too small for a window of its own: it shares the next one
    steps.push({ from: lit, to: now - 1, items, left: 0 });
    lit = now;
    items = [];
  }
  for (let from = points; from < k.max;) {
    let need = Math.ceil(((from + 1) * target) / k.max);
    if (pointsFor(k.max, need, target) <= from) need++;
    const to = Math.max(from + 1, pointsFor(k.max, need, target));
    steps.push({ from, to: to - 1, items: [], left: need - value });
    from = to;
  }
  return steps;
}

const DO: Record<KpiKey, { text: (n: number) => string; href: string; label: string }> = {
  commission: { text: (n) => `${moneyShort(Math.ceil(n / 1e4) * 1e4)} шимтгэл авбал`, href: "/dashboard/listings", label: "Зарууд руу очих" },
  viewings: { text: (n) => `${n} үзлэг хийвэл`, href: "/dashboard/viewings", label: "Үзлэг товлох" },
  deals: { text: (n) => `${n} гэрээ хийвэл`, href: "/dashboard/listings", label: "Зарууд руу очих" },
  listings: { text: (n) => `${n} зар оруулбал`, href: "/dashboard/listings/new", label: "Шинэ зар оруулах" },
  shares: { text: (n) => `${n} пост тавибал`, href: "/dashboard/share", label: "Группт тавих" },
};

type Pick = { k: KpiKey; i: number };

export function Tower({ m, now, lit, full, part, onPart, children }: {
  m: KpiMonth; now: boolean; lit: (k: KpiKey) => number; full: boolean; part: KpiKey | null; onPart: (k: KpiKey | null) => void; children: (k: Part) => React.ReactNode;
}) {
  const [over, setOver] = useState<Pick | null>(null); // under the mouse
  const [pin, setPin] = useState<Pick | null>(null); // clicked or tapped: the card stays and has buttons
  const box = useRef<HTMLDivElement>(null);
  const at = pin ?? over; // a card with buttons stays put while the mouse moves to it
  const pinned = !!pin;

  useEffect(() => {
    if (!pin) return;
    const close = () => { setPin(null); onPart(null); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [pin, onPart]);

  function choose(p: Pick | null) {
    setPin(p);
    setOver(null);
    onPart(p?.k ?? null);
    // On a phone the card opens at the bottom of the screen, so the building moves up out of its way.
    const el = box.current;
    if (p && el && window.matchMedia("(max-width: 700px)").matches && el.getBoundingClientRect().bottom > window.innerHeight - 290)
      el.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
  }

  function windowAt(e: React.MouseEvent<SVGSVGElement>): Pick | null {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * PIC.w, y = ((e.clientY - r.top) / r.height) * PIC.h;
    const f = FLOORS.find((f) => y >= f.y - GAP / 2 && y < f.y + f.h + GAP / 2);
    if (!f || x < LEFT || x >= LEFT + BAY * 5) return null;
    const row = Math.min(f.k.max / 5 - 1, Math.max(0, Math.floor((y - f.y) / ROW)));
    return { k: f.k.key, i: row * 5 + Math.floor((x - LEFT) / BAY) };
  }

  const k = at && KPI.find((x) => x.key === at.k)!;
  const steps = k ? stepsOf(k, m) : [];
  const n = at ? steps.findIndex((s) => at.i >= s.from && at.i <= s.to) : -1;
  const step = steps[n];
  // A dark window is lit by everything up to it, so all of those glow.
  const from = step && k ? (step.items.length ? step.from : m.parts[k.key].points) : 0;
  const marked = step && k ? Array.from({ length: step.to - from + 1 }, (_, i) => spot(k.key, from + i)) : [];
  // The card stands clear of the marked windows: above them, or below when they are near the top.
  const x = at ? spot(at.k, at.i).x : 0;
  const top = marked[0]?.y ?? 0, bottom = (marked.at(-1)?.y ?? 0) + ROW;
  const go = (d: number) => k && setPin({ k: k.key, i: steps[(n + d + steps.length) % steps.length].from });

  return (
    <div className="tower" ref={box}>
      <svg
        viewBox={`0 0 ${PIC.w} ${PIC.h}`} aria-hidden="true"
        onPointerMove={(e) => { if (e.pointerType === "mouse") setOver(windowAt(e)); }}
        onPointerLeave={() => setOver(null)}
        onClick={(e) => { const p = windowAt(e); choose(p && pin && p.k === pin.k && p.i === pin.i ? null : p); }}
      >
        <clipPath id="tower-lit">
          {/* The penthouse comes on only when every window below it is lit. */}
          {full && <rect x={PENTHOUSE.x} y={PENTHOUSE.y} width={PENTHOUSE.w} height={PENTHOUSE.h} />}
          {KPI.flatMap((x) => Array.from({ length: lit(x.key) }, (_, i) => <rect key={`${x.key}${i}`} {...spot(x.key, i)} width={BAY} height={ROW} />))}
        </clipPath>
        <clipPath id="tower-next">{marked.map((s) => <rect key={`${s.x} ${s.y}`} {...s} width={BAY} height={ROW} />)}</clipPath>
        <image href="/kpi-tower.webp" width={PIC.w} height={PIC.h} />
        <image href="/kpi-tower-lit.webp" width={PIC.w} height={PIC.h} clipPath="url(#tower-lit)" />
        {part && FLOORS.map(({ k: x, y, h }) => x.key !== part && <rect key={x.key} className="tower-dim" x={LEFT} y={y} width={BAY * 5} height={h} />)}
        {step && !step.items.length && now && <image className="tower-next" href="/kpi-tower-lit.webp" width={PIC.w} height={PIC.h} clipPath="url(#tower-next)" />}
        {marked.map((s) => <rect key={`${s.x} ${s.y}`} className="tower-mark" x={s.x + 5} y={s.y + 4} width={BAY - 10} height={ROW - 8} rx={5} />)}
      </svg>
      {FLOORS.map(({ k: x, y, h }) => (
        <button
          key={x.key} type="button" className={part && part !== x.key ? "floor dim" : "floor"} aria-pressed={part === x.key} style={{ top: pct(y), height: pct(h) }}
          onClick={() => choose(part === x.key ? null : { k: x.key, i: Math.min(m.parts[x.key].points, x.max - 1) })}
        >
          <span>{children(x)}</span>
        </button>
      ))}
      {step && k && (
        <div
          className={pinned ? "win-card pinned" : "win-card"} aria-live="polite"
          style={{ ["--x" as string]: (x + BAY / 2) / PIC.w, ...(top < PIC.h * 0.26 ? { top: pct(bottom) } : { bottom: pct(PIC.h - top) }) }}
        >
          {step.items.length ? <Lit k={k} step={step} pinned={pinned} /> : <Dark k={k} step={step} m={m} now={now} pinned={pinned} />}
          {pinned && (
            <div className="win-nav">
              <button type="button" onClick={() => go(-1)} aria-label="Өмнөх"><Icon name="back" size={22} /></button>
              <span>{k.label}, {step.from + 1 === step.to + 1 ? step.to + 1 : `${step.from + 1}–${step.to + 1}`} / {k.max}</span>
              <button type="button" className="next" onClick={() => go(1)} aria-label="Дараах"><Icon name="back" size={22} /></button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Lit({ k, step, pinned }: { k: Part; step: Step; pinned: boolean }) {
  const last = step.items.at(-1)!;
  const many = step.items.length > 1;
  const names = [...new Set(step.items.map((e) => e.title))];
  const link = !many && last.href;
  return (
    <>
      <b className="win-plus">+{step.to - step.from + 1} оноо</b>
      <strong>{many ? (k.unit ? `${step.items.length} ${k.unit}` : `${step.items.length} гэрээний шимтгэл`) : last.title}</strong>
      <p>
        {many ? `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` болон өөр ${names.length - 2}` : ""}` : [k.key === "commission" && moneyShort(last.size), last.note, dayLabel(last.at)].filter(Boolean).join(" · ")}
      </p>
      {pinned && link && (link.startsWith("/") ? <Link href={link}>Нээж харах</Link> : <a href={link} target="_blank" rel="noreferrer">Постыг харах</a>)}
    </>
  );
}

function Dark({ k, step, m, now, pinned }: { k: Part; step: Step; m: KpiMonth; now: boolean; pinned: boolean }) {
  const next = m.score - m.parts[k.key].points + step.to + 1;
  if (!now) return <><strong>Энэ цонх асаагүй</strong><p>{k.unit ? `${step.left} ${k.unit}` : `${moneyShort(step.left)} шимтгэл`} дутсан.</p></>;
  return (
    <>
      <b className="win-plus">{m.score} → {next} оноо</b>
      <strong>Дахиад {DO[k.key].text(step.left)} асна</strong>
      {pinned && <Link href={DO[k.key].href}>{DO[k.key].label}</Link>}
    </>
  );
}
