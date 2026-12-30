"use client";

import Link from "next/link";
import { useState } from "react";
import { addUp, concerns, NOTHING, ranked, scoreOf, type Numbers } from "@/lib/branchScore";
import { moneyShort } from "@/lib/format";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { Face } from "../ui";
import { useLoad } from "../useLoad";
import { commission, Listings, monthName, type Branch } from "./pieces";

type Metric = "score" | "commission" | "deals" | "viewings";
const METRICS: { key: Metric; label: string; text: (n: number) => string }[] = [
  { key: "score", label: "Нийт оноо", text: (n) => `${n} оноо` },
  { key: "commission", label: "Шимтгэл", text: (n) => moneyShort(Math.round(n)) },
  { key: "deals", label: "Гэрээ", text: (n) => `${n} гэрээ` },
  { key: "viewings", label: "Үзлэг", text: (n) => `${n} үзлэг` },
];
const COLUMNS: { key: Exclude<keyof Numbers, "commission" | "commissionUsd">; label: string }[] = [
  { key: "deals", label: "Гэрээ" },
  { key: "viewings", label: "Болсон үзлэг" },
  { key: "listings", label: "Шинэ зар" },
  { key: "clients", label: "Шинэ үйлчлүүлэгч" },
  { key: "shares", label: "Группт тавьсан" },
];
const FEW = 6;

// Brokers only: who is doing best, who needs a call, and everything the branch has for sale or rent.
export default function BranchPage() {
  const { data, err } = useLoad<Branch>("/api/branch");
  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  return data ? <Dashboard data={data} /> : <Loading rows={3} />;
}

function Dashboard({ data }: { data: Branch }) {
  const last = data.months.length - 1;
  const [period, setPeriod] = useState<number | "quarter">(last); // an index into data.months
  const [metric, setMetric] = useState<Metric>("score");
  const [all, setAll] = useState(false);

  const now = period === "quarter" || period === last;
  // The quarter so far: one to three months, ending with this one.
  const size = period === "quarter" ? ((Number(data.today.slice(5, 7)) - 1) % 3) + 1 : 1;
  const rows = data.agents.map((a) => {
    const n = period === "quarter" ? addUp(a.months.slice(-size)) : a.months[period];
    const before = period === "quarter" ? NOTHING : period === last ? a.lastMonthSoFar : a.months[period - 1];
    return { ...a, n, before, score: scoreOf(n, size) };
  });
  const total = addUp(rows.map((r) => r.n));
  const before = period === "quarter" ? null : addUp(rows.map((r) => r.before));

  const m = METRICS.find((x) => x.key === metric)!;
  const of = (r: (typeof rows)[number]) => (metric === "score" ? r.score : r.n[metric]);
  // Equal on the chosen number: the higher score goes first. Equal scores: the higher commission.
  const list = ranked(rows, of, (r) => (metric === "score" ? r.n.commission : r.score));
  const most = Math.max(1, metric === "score" ? 100 : 0, ...list.map((x) => x.value));
  const winners = ranked(rows, (r) => r.score, (r) => r.n.commission).filter((x) => x.top).map((x) => x.row);
  const best = winners[0];
  const when = period === "quarter" ? "Энэ улирал" : monthName(data.months[period]);

  const worries = data.agents
    .map((a) => ({ a, notes: concerns(a) }))
    .filter((x) => x.notes.length)
    .sort((x, y) => (y.a.quietDays ?? 1e6) - (x.a.quietDays ?? 1e6) || y.notes.length - x.notes.length);

  return (
    <div className="page branch">
        <header className="page-head">
          <div><h1>{data.name}</h1></div>
          <div className="kpi-tabs">
            {data.months.slice(-3).map((x, i) => {
              const at = last - 2 + i;
              return <button key={x} type="button" aria-pressed={period === at} onClick={() => setPeriod(at)}>{monthName(x)}</button>;
            })}
            <button type="button" aria-pressed={period === "quarter"} onClick={() => setPeriod("quarter")}>Энэ улирал</button>
          </div>
        </header>
        <div className="branch-cols">
          <section className="card branch-best" aria-live="polite">
            {best && <Face name={best.name} id={best.id} size={72} />}
            <div>
            <p>{now ? `${period === "quarter" ? "Энэ улиралд" : `${when}д`} тэргүүлж байна` : `${when}ын шилдэг агент`}</p>
            {best ? (
              <>
                <strong>{winners.map((w) => w.name).join(", ")}</strong>
                <p><b>{best.score} оноо.</b> {[`${best.n.deals} гэрээ`, `${best.n.viewings} үзлэг`, `${commission(best.n)} шимтгэл`].join(", ")}</p>
              </>
            ) : <strong className="none">Одоогоор үр дүн алга</strong>}
            </div>
          </section>
          <dl className="branch-total">
            <Total label="Шимтгэл" value={commission(total)} now={total.commission} was={before?.commission} text={(n) => moneyShort(Math.round(n))} />
            <Total label="Гэрээ" value={String(total.deals)} now={total.deals} was={before?.deals} />
            <Total label="Болсон үзлэг" value={String(total.viewings)} now={total.viewings} was={before?.viewings} />
            <Total label="Шинэ үйлчлүүлэгч" value={String(total.clients)} now={total.clients} was={before?.clients} />
          </dl>
        </div>
        {before && <p className="branch-note">{now ? `Өмнөх сарын мөн үетэй (1-ээс ${Number(data.today.slice(8))}-ны хооронд) харьцуулав.` : "Өмнөх сартай нь харьцуулав."}</p>}

      <div className="branch-body">
        <section className="card">
          <h2 className="h2">Агентуудын эрэмбэ</h2>
          <div className="nl-chips" role="group" aria-label="Юугаар эрэмбэлэх">
            {METRICS.map((x) => <button key={x.key} type="button" aria-pressed={metric === x.key} onClick={() => setMetric(x.key)}>{x.label}</button>)}
          </div>
          {list.length === 0 && <p className="quiet">Энэ салбарт агент алга. Админ «Агентууд» хуудаснаас нэмнэ.</p>}
          <ol className="rank">
            {list.map(({ row, value, place, top }) => (
              <li key={row.id}>
                <Link href={`/dashboard/branch/${row.id}`} className={top ? "first" : undefined}>
                  <span className="rank-place">{place}</span>
                  <Face name={row.name} id={row.id} size={44} />
                  <span className="rank-who">
                    <span><strong>{row.name}</strong><b>{m.text(value)}</b></span>
                    <span className="rank-bar" aria-hidden="true"><i style={{ width: `${(value / most) * 100}%` }} /></span>
                  </span>
                  <Icon name="chevron" />
                </Link>
              </li>
            ))}
          </ol>
          <p className="quiet">
            {metric === "score" && "Оноо 100 хүртэл: шимтгэл 35, үзлэг 20, гэрээ 15, шинэ зар 15, групп пост 15. Бүх агентыг ижил зорилтоор бодсон тул агентын өөрийнх нь KPI хуудсан дээрх онооноос зөрж болно. "}
            {(metric === "score" || metric === "commission") && total.commissionUsd > 0 && "Доллараар авсан шимтгэл эрэмбэд ороогүй."}
          </p>
        </section>

        <section className="card">
          <h2 className="h2">Анхаарах агентууд</h2>
          <p className="quiet">Өнөөдрийн байдлаар.</p>
          {worries.length === 0 && <p className="quiet">Бүгд идэвхтэй байна. Хоцорсон ажил алга.</p>}
          <ul className="worries">
            {worries.map(({ a, notes }) => (
              <li key={a.id}>
                <Face name={a.name} id={a.id} size={44} />
                <div><Link href={`/dashboard/branch/${a.id}`}>{a.name}</Link>{notes.map((n) => <span key={n}>{n}</span>)}</div>
                {a.phone && <a className="round soft" href={`tel:${a.phone}`} aria-label={`${a.name} руу залгах`}><Icon name="phone" size={22} /></a>}
              </li>
            ))}
          </ul>
        </section>
      </div>

        <section className="card">
          <h2>{when}, бүх үзүүлэлт</h2>
          <div className="qtable-wrap">
            <table className="qtable branch-table">
              <caption className="sr-only">Агент бүрийн үзүүлэлт, {when}</caption>
              <thead>
                <tr><th scope="col">Агент</th><th scope="col">Шимтгэл</th>{COLUMNS.map((c) => <th key={c.key} scope="col">{c.label}</th>)}<th scope="col">Идэвхтэй зар, одоо</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row"><Link href={`/dashboard/branch/${r.id}`}>{r.name}</Link></th>
                    <td>{commission(r.n)}</td>
                    {COLUMNS.map((c) => <td key={c.key}>{r.n[c.key]}</td>)}
                    <td>{r.activeListings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2>Салбарын идэвхтэй зарууд, {data.listings.length}</h2>
          {data.listings.length === 0 && <p className="empty-line"><Icon name="building" /> Одоогоор идэвхтэй зар алга.</p>}
          <Listings listings={all ? data.listings : data.listings.slice(0, FEW)} withAgent />
          {!all && data.listings.length > FEW && <button type="button" className="pill soft" onClick={() => setAll(true)}>Бүх {data.listings.length} зарыг харах</button>}
        </section>
        <p className="quiet">Үйлчлүүлэгчийн зөвхөн тоо харагдана. Нэр, утас нь агентад нь л харагдана.</p>
    </div>
  );
}

function Total({ label, value, now, was, text = String }: { label: string; value: string; now: number; was?: number; text?: (n: number) => string }) {
  const diff = was === undefined ? 0 : now - was;
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {was !== undefined && <span className={diff > 0 ? "up" : undefined}>{diff === 0 ? "Өөрчлөлтгүй" : `${text(Math.abs(diff))} ${diff > 0 ? "илүү" : "дутуу"}`}</span>}
      </dd>
    </div>
  );
}
