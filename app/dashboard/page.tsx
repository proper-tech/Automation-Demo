"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Listing } from "@/lib/listings";
import { STAGE_LABEL } from "@/lib/crmLabels";
import { moneyShort, timeOf, dateTime } from "@/lib/format";
import { Icon } from "./Icon";
import { ActivityCard, FunnelCard, GoalCard, HealthCard, MonthsChart, TasksCard, type HealthRow, type MonthRow, type Task } from "./OverviewParts";

type ViewingRow = { id: string; at: string; listingId: string; listingTitle: string; clientId: string; clientName: string; clientPhone: string };
type Overview = {
  agent: { name: string };
  counts: Record<"draft" | "ready" | "posted" | "sold" | "activeListings" | "openClients" | "newClientsWeek" | "viewingsWeek", number>;
  money: { commissionMonth: number; commissionYear: number; dealsYear: number; pipelineValue: number };
  today: {
    viewings: ViewingRow[];
    followUps: { id: string; name: string; phone: string; stage: keyof typeof STAGE_LABEL; nextFollowUp: string; overdue: boolean }[];
    drafts: { id: string; title: string }[];
  };
  upcoming: ViewingRow[];
  recentListings: Listing[];
  goal: { target: number | null };
  months: MonthRow[];
  funnel: { stage: keyof typeof STAGE_LABEL; count: number }[];
  conversion: number | null;
  sources: { source: string; total: number; won: number }[];
  health: HealthRow[];
  stats: { avgDaysToSell: number | null; avgCommission: number | null; viewsWeek: number; viewingsMonth: number };
  activity: { at: string; kind: string; text: string; href: string }[];
  tasks: Task[];
  tasksOpen: number;
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Өглөөний мэнд" : h < 18 ? "Өдрийн мэнд" : "Оройн мэнд";
}

export default function OverviewPage() {
  const [o, setO] = useState<Overview | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(`/api/overview?tz=${new Date().getTimezoneOffset()}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setO(d);
      })
      .catch((e) => setErr((e as Error).message));
  }, []);

  async function markDone(id: string) {
    await fetch(`/api/viewings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    setO((x) => x && { ...x, today: { ...x.today, viewings: x.today.viewings.filter((v) => v.id !== id) } });
  }

  async function saveGoal(v: number | null) {
    const r = await fetch("/api/goal", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyCommission: v }),
    });
    const d = await r.json();
    if (r.ok) setO((x) => x && { ...x, goal: { target: d.monthlyCommission } });
  }

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!o) return <div className="page"><p className="muted">Ачаалж байна…</p></div>;

  const firstName = o.agent.name.split(/\s+/)[0];
  const todayCount = o.today.viewings.length + o.today.followUps.length;
  const empty = o.counts.activeListings + o.counts.draft + o.counts.sold === 0 && o.counts.openClients === 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>
            {greeting()}, {firstName}
          </h1>
          <p className="muted">
            {todayCount > 0 ? `Өнөөдөр танд ${todayCount} хийх зүйл байна.` : "Өнөөдөр яаралтай хийх зүйл алга."}
          </p>
        </div>
        <div className="head-actions">
          <Link href="/dashboard/clients?new=1" className="btn ghost">
            <Icon name="users" /> Үйлчлүүлэгч нэмэх
          </Link>
          <Link href="/dashboard/listings/new" className="btn primary">
            <Icon name="plus" /> Шинэ зар
          </Link>
        </div>
      </header>

      {empty && (
        <section className="card welcome">
          <h2>Тавтай морил! Эхлэхдээ эдгээрийг хийгээрэй:</h2>
          <ol className="startlist">
            <li>
              <Link href="/dashboard/listings/new">Эхний зараа оруулах</Link>: зураг, үнэ, байршил. AI тайлбарыг нь бичиж өгнө.
            </li>
            <li>
              <Link href="/dashboard/facebook">Facebook хуудсаа холбох</Link>: нэг удаа нэвтэрнэ.
            </li>
            <li>
              <Link href="/dashboard/clients?new=1">Үйлчлүүлэгчдээ бүртгэх</Link>: хэзээ залгахаа сануулна, тохирох байрыг санал болгоно.
            </li>
          </ol>
        </section>
      )}

      {!empty && <GoalCard target={o.goal.target} achieved={o.money.commissionMonth} onSave={saveGoal} />}

      <section className="kpis">
        <Link href="/dashboard/listings" className="kpi">
          <span className="kpi-label">Идэвхтэй зар</span>
          <strong>{o.counts.activeListings}</strong>
          <span className="kpi-sub">{o.counts.draft} ноорог · {o.counts.posted} нийтэлсэн</span>
        </Link>
        <Link href="/dashboard/clients" className="kpi">
          <span className="kpi-label">Идэвхтэй үйлчлүүлэгч</span>
          <strong>{o.counts.openClients}</strong>
          <span className="kpi-sub">Энэ долоо хоногт +{o.counts.newClientsWeek}</span>
        </Link>
        <Link href="/dashboard/viewings" className="kpi">
          <span className="kpi-label">Үзлэг (7 хоногт)</span>
          <strong>{o.counts.viewingsWeek}</strong>
          <span className="kpi-sub">Өнөөдөр {o.today.viewings.length}</span>
        </Link>
        <div className="kpi accent">
          <span className="kpi-label">Энэ сарын шимтгэл</span>
          <strong>{moneyShort(o.money.commissionMonth)}</strong>
          <span className="kpi-sub">
            Энэ жил {moneyShort(o.money.commissionYear)} · {o.money.dealsYear} гэрээ
          </span>
        </div>
      </section>

      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h2>Өнөөдөр</h2>
          </div>
          {todayCount === 0 && o.today.drafts.length === 0 ? (
            <p className="empty-line">Өнөөдөр товлосон үзлэг, залгах үйлчлүүлэгч алга.</p>
          ) : (
            <ul className="agenda">
              {o.today.viewings.map((v) => (
                <li key={v.id}>
                  <span className="agenda-time">{timeOf(v.at)}</span>
                  <span className="agenda-icon blue"><Icon name="calendar" /></span>
                  <div className="agenda-body">
                    <strong>Үзлэг: {v.listingTitle}</strong>
                    {v.clientName && (
                      <span className="muted">
                        {v.clientName}
                        {v.clientPhone && <> · <a href={`tel:${v.clientPhone}`}>{v.clientPhone}</a></>}
                      </span>
                    )}
                  </div>
                  <button className="btn-sm" onClick={() => markDone(v.id)}>
                    <Icon name="check" size={14} /> Болсон
                  </button>
                </li>
              ))}
              {o.today.followUps.map((c) => (
                <li key={c.id}>
                  <span className={c.overdue ? "agenda-time late" : "agenda-time"}>{c.overdue ? "Хоцорсон" : timeOf(c.nextFollowUp)}</span>
                  <span className="agenda-icon green"><Icon name="phone" /></span>
                  <div className="agenda-body">
                    <strong>
                      <Link href={`/dashboard/clients/${c.id}`}>{c.name}</Link>-д залгах
                    </strong>
                    <span className="muted">{STAGE_LABEL[c.stage]}</span>
                  </div>
                  {c.phone && (
                    <a className="btn-sm" href={`tel:${c.phone}`}>
                      <Icon name="phone" size={14} /> {c.phone}
                    </a>
                  )}
                </li>
              ))}
              {o.today.drafts.map((d) => (
                <li key={d.id}>
                  <span className="agenda-time">—</span>
                  <span className="agenda-icon amber"><Icon name="edit" /></span>
                  <div className="agenda-body">
                    <strong>Ноорог зараа дуусгах</strong>
                    <span className="muted">{d.title}</span>
                  </div>
                  <Link className="btn-sm" href={`/dashboard/listings/${d.id}`}>Үргэлжлүүлэх</Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Ойрын үзлэгүүд</h2>
            <Link href="/dashboard/viewings" className="muted small">Бүгдийг харах →</Link>
          </div>
          {o.upcoming.length === 0 ? (
            <p className="empty-line">
              Ойрын 7 хоногт товлосон үзлэг алга. <Link href="/dashboard/viewings?new=1">Үзлэг товлох</Link>
            </p>
          ) : (
            <ul className="agenda">
              {o.upcoming.map((v) => (
                <li key={v.id}>
                  <span className="agenda-time wide">{dateTime(v.at)}</span>
                  <div className="agenda-body">
                    <strong>{v.listingTitle}</strong>
                    {v.clientName && <span className="muted">{v.clientName}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="pipeline-note">
            <Icon name="money" />
            <span>
              Зарж буй байруудын нийт үнэ: <strong>{moneyShort(o.money.pipelineValue)}</strong>
            </span>
          </div>
        </section>
      </div>

      <div className="grid2 top">
        <TasksCard initial={o.tasks} openCount={o.tasksOpen} />
        <ActivityCard items={o.activity} />
      </div>

      {!empty && (
        <>
          <HealthCard rows={o.health} />

          <div className="grid2">
            <MonthsChart months={o.months} />
            <FunnelCard funnel={o.funnel} conversion={o.conversion} sources={o.sources} />
          </div>

          <section className="stat-strip" aria-label="Нэмэлт үзүүлэлт">
            <div>
              <span className="kpi-label">Зарах дундаж хугацаа</span>
              <strong>{o.stats.avgDaysToSell === null ? "—" : `${o.stats.avgDaysToSell} хоног`}</strong>
            </div>
            <div>
              <span className="kpi-label">Нэг гэрээний дундаж шимтгэл</span>
              <strong>{moneyShort(o.stats.avgCommission)}</strong>
            </div>
            <div>
              <span className="kpi-label">Холбоос нээсэн (7 хоног)</span>
              <strong>{o.stats.viewsWeek}</strong>
            </div>
            <div>
              <span className="kpi-label">Болсон үзлэг (энэ сар)</span>
              <strong>{o.stats.viewingsMonth}</strong>
            </div>
          </section>
        </>
      )}

    </div>
  );
}
