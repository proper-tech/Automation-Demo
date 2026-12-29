"use client";

import { useState } from "react";
import type { QuarterRow, statistics } from "@/lib/insights";
import { moneyShort } from "@/lib/format";
import { formatPrice } from "@/lib/postText";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";

type Data = ReturnType<typeof statistics>;
type Metric = "commission" | "deals" | "listings" | "clients" | "viewings";
const METRICS: { key: Metric; label: string }[] = [
  { key: "commission", label: "Шимтгэл" },
  { key: "deals", label: "Гэрээ" },
  { key: "listings", label: "Шинэ зар" },
  { key: "clients", label: "Шинэ үйлчлүүлэгч" },
  { key: "viewings", label: "Болсон үзлэг" },
];
const ROMAN = ["I", "II", "III", "IV"];
const MONTHS = ["1–3 сар", "4–6 сар", "7–9 сар", "10–12 сар"];
const show = (m: Metric, n: number) => (m === "commission" ? moneyShort(n) : String(n));
const one = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

export default function StatsPage() {
  const { data, err } = useLoad<Data>("/api/stats");
  const [yearIndex, setYearIndex] = useState(0); // 0 = this year
  const [metric, setMetric] = useState<Metric>("commission");

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} />;

  const { year, quarters } = data.years[yearIndex];
  const x = data.extra;
  const usd = quarters.reduce((s, q) => s + q.commissionUsd, 0);
  const sourceMax = Math.max(1, ...data.sources.map((s) => s.count));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Улирлын тайлан</h1>
          <p className="muted">Гэрээ, шимтгэл, зар, үйлчлүүлэгч улирал бүрээр.</p>
        </div>
        {data.years.length > 1 && (
          <div className="year-pick">
            <button className="btn ghost" aria-label="Өмнөх он" disabled={yearIndex === data.years.length - 1} onClick={() => setYearIndex((i) => i + 1)}>‹</button>
            <strong>{year} он</strong>
            <button className="btn ghost" aria-label="Дараагийн он" disabled={yearIndex === 0} onClick={() => setYearIndex((i) => i - 1)}>›</button>
          </div>
        )}
      </header>

      <section className="card">
        <div className="seg">
          {METRICS.map((m) => (
            <button key={m.key} className={metric === m.key ? "on" : ""} aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>{m.label}</button>
          ))}
        </div>
        <QuarterChart quarters={quarters} metric={metric} title={`${METRICS.find((m) => m.key === metric)!.label}, ${year} он`} />

        <div className="qtable-wrap">
          <table className="qtable">
            <caption className="sr-only">{year} оны улирал бүрийн үзүүлэлт</caption>
            <thead>
              <tr><th></th>{ROMAN.map((r) => <th key={r} scope="col">{r}</th>)}<th scope="col">Нийт</th></tr>
            </thead>
            <tbody>
              {METRICS.map((m) => (
                <tr key={m.key}>
                  <th scope="row">{m.label}{m.key === "commission" && ", сая ₮"}</th>
                  {quarters.map((q) => <td key={q.q}>{q.future ? "—" : m.key === "commission" ? one(q.commission / 1e6) : q[m.key]}</td>)}
                  <td><strong>{m.key === "commission" ? one(quarters.reduce((s, q) => s + q.commission, 0) / 1e6) : quarters.reduce((s, q) => s + q[m.key], 0)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {usd > 0 && <p className="muted small">Доллараар авсан {moneyShort(usd, "USD")} шимтгэлийг төгрөгийн дүнд оруулаагүй.</p>}
      </section>

      <h2 className="stats-title">Нийт хугацаанд</h2>
      <div className="extra-stats">
        <Extra label="Зарагдах дундаж хугацаа" value={x.daysToSell === null ? null : `${Math.round(x.daysToSell)} хоног`} sub="Зар оруулснаас хойш" />
        <Extra label="Нэг гэрээний дундаж шимтгэл" value={x.commissionPerDeal === null ? null : moneyShort(Math.round(x.commissionPerDeal))} sub={`Нийт ${x.deals} гэрээ`} />
        <Extra label="Нэг гэрээнд хийсэн үзлэг" value={x.viewingsPerDeal === null ? null : one(x.viewingsPerDeal)} sub="Дунджаар" />
        <Extra label="Гэрээ хийсэн үйлчлүүлэгч" value={x.winRate === null ? null : `${x.winRate}%`} sub={`Шийдсэн ${x.decided} хүнээс ${x.won}`} />
        <Extra label="Зарын холбоос нээсэн" value={`${x.opensTotal} удаа`} sub={`Энэ 7 хоногт ${x.opensWeek}`} />
      </div>

      {data.sources.length > 0 && (
        <section className="card">
          <h2>Үйлчлүүлэгч хаанаас ирсэн бэ</h2>
          <ul className="sources-bars">
            {data.sources.map((s) => (
              <li key={s.name}>
                <span>{s.name}</span>
                <span className="track"><span style={{ width: `${(s.count / sourceMax) * 100}%` }} /></span>
                <strong>{s.count}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Extra({ label, value, sub }: { label: string; value: string | null; sub: string }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <strong>{value ?? "—"}</strong>
      <span className="kpi-sub">{value === null ? "Хараахан мэдээлэл алга" : sub}</span>
    </div>
  );
}

// Four columns, one per quarter, each with its value on top. Pointing at a column shows the exact amount
// and the change from the quarter before.
function QuarterChart({ quarters, metric, title }: { quarters: QuarterRow[]; metric: Metric; title: string }) {
  const max = Math.max(0, ...quarters.map((q) => q[metric]));
  return (
    <figure className={max ? "qchart" : "qchart none"}>
      <figcaption>{title}</figcaption>
      <div className="qcols">
        {quarters.map((q, i) => {
          const value = q[metric];
          const before = i > 0 && !q.future ? value - quarters[i - 1][metric] : null;
          const exact = metric === "commission" ? formatPrice(value, "MNT") || "0 ₮" : String(value);
          return (
            <div key={q.q} className={q.current ? "qcol now" : "qcol"} tabIndex={q.future ? undefined : 0}>
              <div className="qplot">
                <span className="qvalue">{q.future ? "" : show(metric, value)}</span>
                {!q.future && <span className="qbar" style={{ height: max ? `${(value / max) * 150}px` : 0 }} />}
              </div>
              <strong>{ROMAN[i]}<span className="qword"> улирал</span></strong>
              <small className="muted">{q.current ? "одоо" : MONTHS[i]}</small>
              {!q.future && (
                <span className="qtip" role="tooltip">
                  <strong>{exact}</strong>
                  {before !== null && (
                    <span>{before === 0 ? "Өмнөх улиралтай адил" : `Өмнөх улирлаас ${show(metric, Math.abs(before))} ${before > 0 ? "их" : "бага"}`}</span>
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {max === 0 && <p className="empty-line"><Icon name="chart" /> Энэ онд бүртгэл алга. Ажил явахын хэрээр энд харагдана.</p>}
    </figure>
  );
}
