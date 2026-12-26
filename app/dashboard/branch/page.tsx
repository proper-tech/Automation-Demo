"use client";

import Link from "next/link";
import { useState } from "react";
import type { AgentResults, branchReport } from "@/lib/branches";
import { moneyShort } from "@/lib/format";
import { DEAL_LABEL, formatPrice } from "@/lib/postText";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";

type Data = Awaited<ReturnType<typeof branchReport>>;
type Count = Exclude<keyof AgentResults, "id" | "name" | "commission" | "commissionUsd">;
const COUNTS: { key: Count; label: string }[] = [
  { key: "deals", label: "Гэрээ" },
  { key: "viewings", label: "Болсон үзлэг" },
  { key: "newListings", label: "Шинэ зар" },
  { key: "newClients", label: "Шинэ үйлчлүүлэгч" },
  { key: "shares", label: "Группт хуваалцсан" },
  { key: "activeListings", label: "Идэвхтэй зар" },
];

// Brokers only: how each agent of the branch is doing, and everything the branch has for sale or rent.
export default function BranchPage() {
  const { data, err } = useLoad<Data>("/api/branch");
  const [period, setPeriod] = useState<"month" | "quarter">("month");

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} />;

  const agents = data[period];
  const total = (key: Exclude<keyof AgentResults, "id" | "name">) => agents.reduce((s, a) => s + a[key], 0);
  const money = (mnt: number, usd: number) => [mnt || !usd ? moneyShort(Math.round(mnt)) : "", usd ? moneyShort(usd, "USD") : ""].filter(Boolean).map((x) => x.replaceAll(" ", "\u00a0")).join(" + "); // an amount never breaks across lines

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{data.name}</h1>
          <p className="muted">{agents.length} агент, {data.listings.length} идэвхтэй зар. Үйлчлүүлэгчийн зөвхөн тоо харагдана.</p>
        </div>
        <div className="seg">
          <button className={period === "month" ? "on" : ""} aria-pressed={period === "month"} onClick={() => setPeriod("month")}>Энэ сар</button>
          <button className={period === "quarter" ? "on" : ""} aria-pressed={period === "quarter"} onClick={() => setPeriod("quarter")}>Энэ улирал</button>
        </div>
      </header>

      <div className="extra-stats">
        <Kpi label="Шимтгэл" value={money(total("commission"), total("commissionUsd"))} />
        <Kpi label="Гэрээ" value={String(total("deals"))} />
        <Kpi label="Болсон үзлэг" value={String(total("viewings"))} />
        <Kpi label="Шинэ үйлчлүүлэгч" value={String(total("newClients"))} />
      </div>

      <section className="card">
        <h2>Агентууд</h2>
        <div className="qtable-wrap">
          <table className="qtable branch-table">
            <caption className="sr-only">Агент бүрийн үзүүлэлт</caption>
            <thead>
              <tr><th scope="col">Агент</th><th scope="col">Шимтгэл</th>{COUNTS.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.name}</th>
                  <td>{money(a.commission, a.commissionUsd)}</td>
                  {COUNTS.map((c) => <td key={c.key}>{a[c.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Салбарын идэвхтэй зарууд</h2>
        {data.listings.length === 0 && <p className="empty-line"><Icon name="building" /> Одоогоор идэвхтэй зар алга.</p>}
        <ul className="agent-rows">
          {data.listings.map((l) => (
            <li key={l.id}>
              <div>
                <strong>{l.title}</strong>
                <span className="muted">
                  {[DEAL_LABEL[l.dealType], formatPrice(l.price, l.currency), l.rooms !== null && `${l.rooms} өрөө`, l.areaSqm !== null && `${l.areaSqm} м²`, l.district, l.address].filter(Boolean).join(" · ")}
                </span>
                <span className="muted small">{l.agentName}</span>
              </div>
              <Link href={`/p/${l.id}`} target="_blank" className="btn-sm">Зар үзэх</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return <div className="kpi"><span className="kpi-label">{label}</span><strong>{value}</strong></div>;
}
