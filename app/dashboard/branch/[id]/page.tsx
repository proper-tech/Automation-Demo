"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { concerns, partsOf, scoreOf } from "@/lib/branchScore";
import { moneyShort } from "@/lib/format";
import { Icon } from "../../Icon";
import { Loading } from "../../Loading";
import { Face } from "../../ui";
import { useLoad } from "../../useLoad";
import { Listings, monthName, type Branch, type BranchAgent } from "../pieces";

// Brokers only: one agent of the branch, month by month.
export default function BranchAgentPage() {
  const { id } = useParams<{ id: string }>();
  const { data, err } = useLoad<Branch>("/api/branch");
  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} />;
  const agent = data.agents.find((a) => a.id === id);
  if (!agent) return <div className="page"><p className="note err-note">Энэ агент танай салбарт алга.</p><Link href="/dashboard/branch">Салбар руу буцах</Link></div>;
  return <Agent data={data} agent={agent} />;
}

function Agent({ data, agent }: { data: Branch; agent: BranchAgent }) {
  const [at, setAt] = useState(data.months.length - 1);
  const scores = agent.months.map((n) => scoreOf(n));
  const month = agent.months[at];
  const notes = concerns(agent);
  const listings = data.listings.filter((l) => l.agentId === agent.id);

  return (
    <div className="page branch">
        <header className="page-head">
          <div>
            <Link href="/dashboard/branch" className="muted small">← {data.name}</Link>
            <h1 className="branch-who"><Face name={agent.name} id={agent.id} size={56} /> {agent.name}</h1>
          </div>
          {agent.phone && <a className="pill go" href={`tel:${agent.phone}`}><Icon name="phone" size={20} /> {agent.phone}</a>}
        </header>
        <div className="branch-body even">
          <section className="card">
            <h2>Сарын оноо, 6 сараар</h2>
            <div className="bars">
              {data.months.map((m, i) => (
                <button key={m} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>
                  <b>{scores[i]}</b><span style={{ height: `${Math.max(1, scores[i] * 0.74)}%` }} /><small>{monthName(m)}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="card" aria-live="polite">
            <h2>{monthName(data.months[at])}: {scores[at]} оноо</h2>
            <ul className="parts">
              {partsOf(month).map((p) => {
                const show = (n: number) => (p.key === "commission" ? moneyShort(Math.round(n)) : String(n));
                return (
                  <li key={p.key}>
                    <span><strong>{p.label}</strong><small>{show(p.value)} / {show(p.target)}</small></span>
                    <span className="part-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (p.value / p.target) * 100)}%` }} /></span>
                  </li>
                );
              })}
            </ul>
            <p className="branch-note">
              Шинэ үйлчлүүлэгч: {month.clients}.
              {month.commissionUsd > 0 && ` Доллараар авсан ${moneyShort(month.commissionUsd, "USD")} шимтгэл оноонд ороогүй.`}
            </p>
          </section>
        </div>
        {notes.length > 0 && (
          <section className="card">
            <h2>Анхаарах зүйл</h2>
            <ul className="plain-list">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>
        )}
        <section className="card">
          <h2>Идэвхтэй зарууд, {listings.length}</h2>
          {listings.length === 0 && <p className="empty-line"><Icon name="building" /> Одоогоор идэвхтэй зар алга.</p>}
          <Listings listings={listings} />
        </section>
    </div>
  );
}
