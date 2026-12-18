"use client";

import Link from "next/link";
import { useState } from "react";
import { STAGE_LABEL } from "@/lib/crmLabels";
import { dateTime, dayLabel, inDays, moneyShort } from "@/lib/format";
import { formatPrice, STATUS_LABEL } from "@/lib/postText";
import { Icon } from "./Icon";

// ---- Monthly goal ------------------------------------------------------------------

export function GoalCard({ target, achieved, onSave }: { target: number | null; achieved: number; onSave: (v: number | null) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(target ? String(target / 1e6) : "");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const n = Number(val.replace(",", "."));
    await onSave(val.trim() && n > 0 ? Math.round(n * 1e6) : null);
    setBusy(false);
    setEditing(false);
  }

  if (editing || !target) {
    return (
      <section className="card goal">
        <form onSubmit={save} className="goal-form">
          <div>
            <h2>Энэ сарын шимтгэлийн зорилго</h2>
            <p className="muted small">Сард хэдэн төгрөгийн шимтгэл олохыг зорьж байгаагаа бичээрэй. Хэр ойртсоныг энд харуулна.</p>
          </div>
          <label className="goal-input">
            <input type="text" inputMode="decimal" placeholder="жишээ нь 10" value={val} onChange={(e) => setVal(e.target.value)} aria-label="Зорилго, сая төгрөгөөр" />
            <span>сая ₮</span>
          </label>
          <button className="btn primary" disabled={busy}>Хадгалах</button>
          {target && (
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Болих</button>
          )}
        </form>
      </section>
    );
  }

  const pct = Math.min(100, Math.round((achieved / target) * 100));
  const left = Math.max(0, target - achieved);
  const now = new Date();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  return (
    <section className="card goal">
      <div className="goal-top">
        <div>
          <span className="kpi-label">Энэ сарын зорилго</span>
          <div className="goal-nums">
            <strong>{moneyShort(achieved)}</strong>
            <span className="muted"> / {moneyShort(target)}</span>
          </div>
        </div>
        <div className="goal-side">
          <strong className={pct >= 100 ? "good" : ""}>{pct}%</strong>
          <button className="link-btn" onClick={() => setEditing(true)}>Өөрчлөх</button>
        </div>
      </div>
      <div className="goal-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small">
        {pct >= 100
          ? "Баяр хүргэе! Энэ сарын зорилгоо биелүүллээ."
          : `Зорилгод хүрэхэд ${moneyShort(left)} дутуу байна. Сар дуусахад ${daysLeft} хоног үлдлээ.`}
      </p>
    </section>
  );
}

// ---- 6-month chart -----------------------------------------------------------------

export type MonthRow = { key: string; month: number; commission: number; deals: number; newClients: number; viewings: number };
const METRICS = [
  { key: "commission", label: "Шимтгэл", fmt: (n: number) => moneyShort(n) },
  { key: "deals", label: "Гэрээ", fmt: (n: number) => `${n} гэрээ` },
  { key: "newClients", label: "Шинэ үйлчлүүлэгч", fmt: (n: number) => `${n} хүн` },
  { key: "viewings", label: "Болсон үзлэг", fmt: (n: number) => `${n} үзлэг` },
] as const;

export function MonthsChart({ months }: { months: MonthRow[] }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]["key"]>("commission");
  const [hover, setHover] = useState<number | null>(null);
  const m = METRICS.find((x) => x.key === metric)!;
  const values = months.map((r) => r[metric]);
  const max = Math.max(...values, 0);
  const total = values.reduce((s, v) => s + v, 0);
  const shown = hover ?? months.length - 1;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Сүүлийн 6 сар</h2>
        <div className="seg" role="tablist">
          {METRICS.map((x) => (
            <button key={x.key} role="tab" aria-selected={metric === x.key} className={metric === x.key ? "on" : ""} onClick={() => setMetric(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <p className="chart-readout">
        <span className="muted">{months[shown].month}-р сар:</span> <strong>{m.fmt(values[shown])}</strong>
        <span className="muted small"> · 6 сарын нийт {m.fmt(total)}</span>
      </p>
      <div className="bars" onMouseLeave={() => setHover(null)}>
        {months.map((r, i) => {
          const h = max > 0 ? Math.max(values[i] > 0 ? 4 : 0, (values[i] / max) * 100) : 0;
          return (
            <button
              key={r.key}
              className={`bar-col${i === shown ? " on" : ""}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${r.month}-р сар: ${m.fmt(values[i])}`}
            >
              <span className="bar-track">
                <span className="bar" style={{ height: `${h}%` }} />
              </span>
              <span className="bar-label">{r.month}-р сар</span>
            </button>
          );
        })}
      </div>
      {max === 0 && <p className="muted small center">Энэ хугацаанд бүртгэл алга. Ажил явахын хэрээр энд харагдана.</p>}
    </section>
  );
}

// ---- Client funnel and sources -----------------------------------------------------

type Stage = keyof typeof STAGE_LABEL;
export function FunnelCard({
  funnel,
  conversion,
  sources,
}: {
  funnel: { stage: Stage; count: number }[];
  conversion: number | null;
  sources: { source: string; total: number; won: number }[];
}) {
  const max = Math.max(...funnel.map((f) => f.count), 1);
  const srcMax = Math.max(...sources.map((s) => s.total), 1);
  return (
    <section className="card">
      <div className="card-head">
        <h2>Үйлчлүүлэгчийн шат</h2>
        <Link href="/dashboard/clients" className="muted small">Бүгдийг харах →</Link>
      </div>
      <ul className="hbars">
        {funnel.map((f) => (
          <li key={f.stage}>
            <span className="hbar-label">{STAGE_LABEL[f.stage]}</span>
            <span className="hbar-track">
              <span className={`hbar st-${f.stage}`} style={{ width: `${(f.count / max) * 100}%` }} />
            </span>
            <strong className="hbar-val">{f.count}</strong>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {conversion === null
          ? "Гэрээ хийсэн эсвэл болсонгүй гэж тэмдэглэсэн үйлчлүүлэгч алга."
          : `Шийдвэрлэсэн үйлчлүүлэгчдийн ${conversion}% нь гэрээ хийсэн.`}
      </p>
      {sources.length > 0 && (
        <>
          <h3 className="subhead">Үйлчлүүлэгч хаанаас ирж байна</h3>
          <ul className="hbars">
            {sources.map((s) => (
              <li key={s.source}>
                <span className="hbar-label">{s.source}</span>
                <span className="hbar-track">
                  <span className="hbar src" style={{ width: `${(s.total / srcMax) * 100}%` }} />
                </span>
                <strong className="hbar-val">{s.total}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ---- Listing health ----------------------------------------------------------------

export type HealthRow = {
  id: string;
  title: string;
  image: string | null;
  status: "ready" | "posted";
  price: number | null;
  currency: string;
  daysListed: number;
  views: number;
  viewsWeek: number;
  viewings: number;
  interested: number;
  tips: string[];
};

export function HealthCard({ rows }: { rows: HealthRow[] }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Зарын байдал</h2>
        <span className="muted small">Зах зээл дээр буй {rows.length} зар</span>
      </div>
      {rows.length === 0 ? (
        <p className="empty-line">
          Одоогоор зарж буй зар алга. <Link href="/dashboard/listings/new">Шинэ зар оруулах</Link>
        </p>
      ) : (
        <div className="table-wrap">
          <table className="table health">
            <thead>
              <tr>
                <th>Зар</th>
                <th className="num">Зарласнаас хойш</th>
                <th className="num" title="Үйлчлүүлэгчид илгээсэн холбоосыг нээсэн тоо">Холбоос нээсэн</th>
                <th className="num">Үзлэг</th>
                <th className="num" title="Хэрэгцээ нь таарч буй идэвхтэй үйлчлүүлэгч">Тохирох үйлчлүүлэгч</th>
                <th>Зөвлөгөө</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/dashboard/listings/${r.id}`} className="health-title">
                      {r.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/uploads/${r.image}`} alt="" />
                      ) : (
                        <span className="noimg-xs"><Icon name="building" size={16} /></span>
                      )}
                      <span>
                        <strong>{r.title}</strong>
                        <span className="muted small">
                          {formatPrice(r.price, r.currency) || "Үнэгүй"} · <span className={`status s-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="num">
                    <span className={r.daysListed >= 30 ? "warn-text" : ""}>{r.daysListed} хоног</span>
                  </td>
                  <td className="num">
                    {r.views}
                    {r.viewsWeek > 0 && <span className="muted small"> (+{r.viewsWeek} 7 хоногт)</span>}
                  </td>
                  <td className="num">{r.viewings}</td>
                  <td className="num">{r.interested}</td>
                  <td className="tips">
                    {r.tips.length === 0 ? (
                      <span className="good small"><Icon name="check" size={14} /> Сайн байна</span>
                    ) : (
                      <ul>
                        {r.tips.slice(0, 2).map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---- To-do list --------------------------------------------------------------------

export type Task = { id: string; text: string; due: string | null; done: boolean };

export function TasksCard({ initial, openCount }: { initial: Task[]; openCount: number }) {
  const [tasks, setTasks] = useState(initial);
  const [count, setCount] = useState(openCount);
  const [text, setText] = useState("");
  const [due, setDue] = useState<"" | "today" | "tomorrow" | "week">("today");
  const [err, setErr] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setErr("");
    setText("");
    const dueIso = due === "today" ? inDays(0, 18) : due === "tomorrow" ? inDays(1, 18) : due === "week" ? inDays(7, 18) : null;
    const r = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: value, due: dueIso }),
    });
    const d = await r.json();
    if (!r.ok) {
      setText(value);
      return setErr(d.error || "Алдаа гарлаа");
    }
    setTasks((x) => [...x, d.task].sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9")));
    setCount((c) => c + 1);
  }

  async function toggle(t: Task) {
    setTasks((x) => x.map((y) => (y.id === t.id ? { ...y, done: !t.done } : y)));
    setCount((c) => c + (t.done ? 1 : -1));
    await fetch(`/api/tasks/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: !t.done }),
    });
  }

  async function remove(t: Task) {
    setTasks((x) => x.filter((y) => y.id !== t.id));
    if (!t.done) setCount((c) => c - 1);
    await fetch(`/api/tasks/${t.id}`, { method: "DELETE" });
  }

  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
  return (
    <section className="card">
      <div className="card-head">
        <h2>Хийх ажлууд</h2>
        <span className="muted small">{count} үлдсэн</span>
      </div>
      <form className="task-add" onSubmit={add}>
        <input type="text" placeholder="Жишээ нь: Гэрээний хуулбар бэлдэх" value={text} onChange={(e) => setText(e.target.value)} aria-label="Шинэ ажил" />
        <select value={due} onChange={(e) => setDue(e.target.value as typeof due)} aria-label="Хэзээ">
          <option value="today">Өнөөдөр</option>
          <option value="tomorrow">Маргааш</option>
          <option value="week">7 хоногт</option>
          <option value="">Хугацаагүй</option>
        </select>
        <button className="btn primary" aria-label="Нэмэх"><Icon name="plus" /></button>
      </form>
      {err && <p className="note err-note">{err}</p>}
      {tasks.length === 0 ? (
        <p className="empty-line">Хийх ажил алга. Дээр бичээд нэмээрэй.</p>
      ) : (
        <ul className="tasks">
          {tasks.map((t) => {
            const late = !t.done && t.due && new Date(t.due).getTime() < startOfToday;
            return (
              <li key={t.id} className={t.done ? "done" : ""}>
                <label>
                  <input type="checkbox" checked={t.done} onChange={() => toggle(t)} />
                  <span>{t.text}</span>
                </label>
                {t.due && <span className={late ? "task-due late" : "task-due"}>{late ? "Хоцорсон" : dayLabel(t.due)}</span>}
                <button className="icon-btn" onClick={() => remove(t)} aria-label="Устгах" title="Устгах">
                  <Icon name="trash" size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---- Activity feed -----------------------------------------------------------------

const KIND_ICON: Record<string, [string, string]> = {
  listing: ["building", "blue"],
  posted: ["send", "blue"],
  sold: ["money", "green"],
  client: ["users", "violet"],
  note: ["edit", "amber"],
  viewing: ["calendar", "green"],
};

export function ActivityCard({ items }: { items: { at: string; kind: string; text: string; href: string }[] }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Сүүлийн үйл ажиллагаа</h2>
      </div>
      {items.length === 0 ? (
        <p className="empty-line">Одоохондоо юу ч болоогүй байна.</p>
      ) : (
        <ul className="feed">
          {items.map((e, i) => {
            const [icon, color] = KIND_ICON[e.kind] ?? ["check", "blue"];
            return (
              <li key={i}>
                <span className={`agenda-icon ${color}`}>
                  <Icon name={icon as Parameters<typeof Icon>[0]["name"]} size={16} />
                </span>
                <div>
                  <Link href={e.href}>{e.text}</Link>
                  <span className="muted small">{dateTime(e.at)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
