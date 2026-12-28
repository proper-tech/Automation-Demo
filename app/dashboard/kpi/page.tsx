"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { KpiMonth } from "@/lib/kpi";
import { KPI, type KpiKey, type Targets } from "@/lib/kpiParts";
import { moneyShort } from "@/lib/format";
import { Robot } from "../../components/Robot";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";
import { still } from "../ui";

type Data = { months: KpiMonth[]; custom: boolean };
const monthNo = (m: string) => Number(m.slice(5));
const show = (k: KpiKey, n: number) => (k === "commission" ? moneyShort(n) : String(n));

export default function KpiPage() {
  const { data, err, reload } = useLoad<Data>("/api/kpi");
  const [tab, setTab] = useState<"score" | "stats">("score");
  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} />;
  return (
    <section className="screen band navy">
      <div className="kpi-tabs">
        <button type="button" aria-pressed={tab === "score"} onClick={() => setTab("score")}>Сарын оноо</button>
        <button type="button" aria-pressed={tab === "stats"} onClick={() => setTab("stats")}>Статистик</button>
      </div>
      {tab === "score" ? <Score data={data} reload={reload} /> : <Stats months={data.months} />}
    </section>
  );
}

// What to say about a month: the change from the month before, then the part that is easiest to fill up.
function advice(m: KpiMonth, before: KpiMonth | undefined, now: boolean) {
  const change = !before?.score ? "" : m.score === before.score ? "Өмнөх сартай адил оноотой байна. " : `Өмнөх сараас ${Math.abs(m.score - before.score)} оноогоор ${m.score > before.score ? "өссөн" : "буурсан"}. `;
  if (m.score === 100) return `${change}Бүх зорилтоо биелүүлсэн. Сайн байна!`;
  if (!now) return change || "Хэсэг бүр дээр дарж дэлгэрэнгүйг нь хараарай.";
  const open = KPI.filter((k) => k.key !== "commission" && m.parts[k.key].points < k.max)
    .map((k) => ({ k, left: m.parts[k.key].target - m.parts[k.key].value, gain: k.max - m.parts[k.key].points }))
    .sort((a, b) => a.left / a.gain - b.left / b.gain)[0];
  return open ? `${change}Дахиад ${open.left} ${open.k.unit} нэмбэл ${open.gain} оноо нэмэгдэнэ.` : `${change}Одоо зөвхөн шимтгэлийн зорилт үлдлээ.`;
}

function Score({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const recent = data.months.slice(-3);
  const [at, setAt] = useState(recent.length - 1);
  const [part, setPart] = useState<KpiKey | null>(null);
  const [editing, setEditing] = useState(false);
  const [p, setP] = useState(0); // 0 to 1: how much of the building is lit
  const m = recent[at];
  const now = at === recent.length - 1;

  useEffect(() => {
    if (still()) { setP(1); return; }
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const x = Math.min(1, Math.max(0, (t - start) / 1200));
      setP(1 - (1 - x) ** 2);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [m]);

  const lit = (k: KpiKey) => Math.round(m.parts[k].points * p);
  const chosen = part && KPI.find((k) => k.key === part)!;
  const x = part && m.parts[part];
  const tip = chosen && x
    ? x.value >= x.target ? `${chosen.label}: зорилтоо биелүүлсэн. Сайн байна!`
      : `${chosen.label}: зорилтод хүрэхэд ${show(chosen.key, x.target - x.value)} ${chosen.unit} дутуу${now ? " байна" : " байсан"}.`
    : advice(m, recent[at - 1] ?? data.months.at(-4), now);

  return (
    <>
      <div className="kpi-cols">
        <div>
          <h1>{monthNo(m.month)}-р сарын оноо</h1>
          <p className="kpi-score" aria-label={`${m.score} оноо, 100-аас`}>{KPI.reduce((s, k) => s + lit(k.key), 0)}</p>
          <div className="kpi-months">
            {recent.map((r, i) => (
              <button key={r.month} type="button" aria-pressed={i === at} onClick={() => { setAt(i); setPart(null); setP(0); }}>
                {r.score}<span style={{ height: Math.max(3, r.score * 0.84) }} />{monthNo(r.month)}-р сар
              </button>
            ))}
          </div>
          <div className="speaks"><Robot size={84} /><p className="bubble-say" aria-live="polite">{tip}</p></div>
        </div>
        <div className="house">
          <svg viewBox="0 0 300 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 46 150 4 300 46z" fill="#ff7a4d" /></svg>
          {KPI.map((k) => {
            const v = m.parts[k.key];
            const on = lit(k.key);
            return (
              <button key={k.key} type="button" className={part && part !== k.key ? "floor dim" : "floor"} aria-pressed={part === k.key} onClick={() => setPart(part === k.key ? null : k.key)}>
                <span className="windows" aria-hidden="true">{Array.from({ length: k.max }, (_, i) => <i key={i} className={i < on ? "on" : ""} />)}</span>
                <span>
                  <strong>{k.label}, {on}/{k.max}{on === k.max && <i className="full"><Icon name="check" size={18} /></i>}</strong>
                  <small>{show(k.key, v.value)} / {show(k.key, v.target)}</small>
                </span>
              </button>
            );
          })}
          <span className="ground" />
        </div>
      </div>
      <div className="kpi-foot">
        <button type="button" className="pill" onClick={() => setEditing(true)}><Icon name="edit" size={20} /> Зорилтоо өөрчлөх</button>
        <p>
          {!data.custom && "Одоо жишээ зорилтоор бодож байна. Өөрийн зорилтоо тавибал оноо танд таарна. "}
          {m.commissionUsd > 0 && `Доллараар авсан ${moneyShort(m.commissionUsd, "USD")} шимтгэл оноонд ороогүй.`}
        </p>
      </div>
      {editing && <TargetForm now={data.months.at(-1)!} onClose={() => setEditing(false)} onSaved={async () => { await reload(); setEditing(false); }} />}
    </>
  );
}

function TargetForm({ now, onClose, onSaved }: { now: KpiMonth; onClose: () => void; onSaved: () => Promise<void> }) {
  const [f, setF] = useState(() => Object.fromEntries(KPI.map((k) => [k.key, String(k.key === "commission" ? now.parts.commission.target / 1e6 : now.parts[k.key].target)])) as Record<KpiKey, string>);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const n = (v: string) => Number(v.replace(",", "."));
    const body = Object.fromEntries(KPI.map((k) => [k.key, k.key === "commission" ? n(f.commission) * 1e6 : n(f[k.key])])) as Targets;
    try {
      const r = await fetch(`/api/kpi?tz=${new Date().getTimezoneOffset()}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error((await r.json()).error);
      await onSaved();
    } catch (x) {
      setErr(x instanceof TypeError ? "Хадгалж чадсангүй. Интернэтээ шалгана уу." : (x as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" aria-label="Сарын зорилт" onSubmit={save}>
        <h2>Сарын зорилт</h2>
        <p className="muted">Энэ сараас эхлэн, дахин өөрчлөх хүртэл хүчинтэй.</p>
        {KPI.map((k, i) => (
          <label key={k.key} className="field">
            <span>{k.label}{k.key === "commission" ? ", сая ₮" : ""}</span>
            <input type="text" inputMode="decimal" autoFocus={i === 0} maxLength={9} required value={f[k.key]} onChange={(e) => setF({ ...f, [k.key]: e.target.value })} />
          </label>
        ))}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onClose}>Болих</button>
          <button className="primary" disabled={busy}>{busy ? "Хадгалж байна…" : "Хадгалах"}</button>
        </div>
      </form>
    </div>
  );
}

const METRICS: { label: string; of: (m: KpiMonth) => number; text?: (n: number) => string }[] = [
  { label: "Шимтгэл", of: (m) => m.parts.commission.value, text: (n) => moneyShort(n) },
  { label: "Чатботоос ирсэн хүн", of: (m) => m.botClients },
  { label: "Facebook-т гарсан зар", of: (m) => m.posts },
  { label: "Болсон үзлэг", of: (m) => m.parts.viewings.value },
];

function Stats({ months }: { months: KpiMonth[] }) {
  const [metric, setMetric] = useState(0);
  const [bar, setBar] = useState(months.length - 1);
  const q = METRICS[metric];
  const text = q.text ?? String;
  const values = useMemo(() => months.map(q.of), [months, q]);
  const max = Math.max(1, ...values);
  const diff = bar ? values[bar] - values[bar - 1] : 0;
  const sources = months[bar].sources;

  return (
    <>
      <h1 className="kpi-title">{q.label}, 6 сараар</h1>
      <p className="kpi-line" aria-live="polite">
        {monthNo(months[bar].month)}-р сар: {text(values[bar])}
        {bar > 0 && (diff === 0 ? ". Өмнөх сартай адил" : `. Өмнөх сараас ${text(Math.abs(diff))} ${diff > 0 ? "их" : "бага"}`)}
      </p>
      <div className="kpi-tabs metrics">
        {METRICS.map((x, i) => <button key={x.label} type="button" aria-pressed={i === metric} onClick={() => setMetric(i)}>{x.label}</button>)}
      </div>
      <div className="bars">
        {months.map((m, i) => (
          <button key={m.month} type="button" aria-pressed={i === bar} onClick={() => setBar(i)}>
            <b>{text(values[i])}</b><span style={{ height: `${Math.max(1, (values[i] / max) * 74)}%` }} /><small>{monthNo(m.month)}-р сар</small>
          </button>
        ))}
      </div>
      <h2>{monthNo(months[bar].month)}-р сард үйлчлүүлэгч хаанаас ирсэн бэ</h2>
      {sources.length ? (
        <div className="source-bar">{sources.map((s) => <span key={s.name} style={{ flexGrow: s.count }}>{s.name} {s.count}</span>)}</div>
      ) : <p className="kpi-line">Энэ сард бүртгэсэн үйлчлүүлэгч алга.</p>}
      <p className="kpi-foot"><Link className="pill" href="/dashboard/stats">Улирлын дэлгэрэнгүй тайлан</Link></p>
    </>
  );
}
