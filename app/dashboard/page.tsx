"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Listing } from "@/lib/listings";
import { STAGE_LABEL } from "@/lib/crmLabels";
import { moneyShort, timeOf, dateTime } from "@/lib/format";
import { STATUS_LABEL, formatPrice } from "@/lib/postText";
import { ReminderSetting } from "./ShareReminder";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { CountUp } from "./motion";
import RollCount from "../components/reactbits/CountUp";
import SpotlightCard from "../components/reactbits/SpotlightCard";

// Yellow light that follows the mouse over a KPI tile (React Bits SpotlightCard).
function Spot({ children }: { children: React.ReactNode }) {
  return (
    <SpotlightCard
      className="kpi-spot"
      theme="light"
      spotlightColor="#ffc93c"
      intensity={0.5}
      spotlightSize={220}
      borderGlow={0.8}
      style={{ "--spotlight-card-surface": "transparent", "--spotlight-card-shadow": "none" } as React.CSSProperties}
    >
      {children}
    </SpotlightCard>
  );
}

type ViewingRow = { id: string; at: string; listingId: string; listingTitle: string; clientId: string; clientName: string; clientPhone: string };
type TaskRow = { id: string; text: string; overdue: boolean };
type Overview = {
  agent: { name: string };
  counts: Record<"draft" | "ready" | "posted" | "sold" | "activeListings" | "openClients" | "newClientsWeek" | "viewingsWeek", number>;
  money: { commissionMonth: number; commissionMonthUsd: number; goalMonth: number | null; commissionYear: number; dealsYear: number; pipelineValue: number };
  today: {
    viewings: ViewingRow[];
    followUps: { id: string; name: string; phone: string; stage: keyof typeof STAGE_LABEL; nextFollowUp: string; overdue: boolean }[];
    tasks: TaskRow[];
    drafts: { id: string; title: string }[];
  };
  upcoming: ViewingRow[];
  recentListings: Listing[];
  sharing: { goal: number; doneToday: number; groups: number; next: { id: string; title: string; image: string | null; openGroups: number }[] };
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Өглөөний мэнд" : h < 18 ? "Өдрийн мэнд" : "Оройн мэнд";
}

export default function OverviewPage() {
  const [o, setO] = useState<Overview | null>(null);
  const [err, setErr] = useState("");
  // What was just marked done, so a wrong tap can be taken back.
  const [undo, setUndo] = useState<{ text: string; back: () => void } | null>(null);
  const [saveErr, setSaveErr] = useState("");

  useEffect(() => {
    fetch(`/api/overview?tz=${new Date().getTimezoneOffset()}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setO(d);
      })
      .catch((e) => setErr((e as Error).message));
  }, []);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  async function setStatus(v: ViewingRow, status: "done" | "scheduled") {
    setSaveErr("");
    const r = await fetch(`/api/viewings/${v.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }).catch(() => null);
    if (!r?.ok) return setSaveErr("Хадгалж чадсангүй. Интернэтээ шалгаад дахин дарна уу.");
    setO((x) => {
      if (!x) return x;
      const others = x.today.viewings.filter((o) => o.id !== v.id);
      const viewings = status === "done" ? others : [...others, v].sort((p, q) => p.at.localeCompare(q.at));
      return { ...x, today: { ...x.today, viewings } };
    });
    setUndo(status === "done" ? { text: "Үзлэг болсон гэж тэмдэглэлээ.", back: () => setStatus(v, "scheduled") } : null);
  }

  async function setTaskDone(t: TaskRow, done: boolean) {
    setSaveErr("");
    const r = await fetch(`/api/tasks/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done }),
    }).catch(() => null);
    if (!r?.ok) return setSaveErr("Хадгалж чадсангүй. Интернэтээ шалгаад дахин дарна уу.");
    setO((x) => {
      if (!x) return x;
      const others = x.today.tasks.filter((o) => o.id !== t.id);
      return { ...x, today: { ...x.today, tasks: done ? others : [...others, t] } };
    });
    setUndo(done ? { text: "Ажлыг хийсэн гэж тэмдэглэлээ.", back: () => setTaskDone(t, false) } : null);
  }

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!o) return <Loading rows={4} />;

  const firstName = o.agent.name.split(/\s+/)[0];
  const todayCount = o.today.viewings.length + o.today.followUps.length + o.today.tasks.length;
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
        </div>
      </header>

      {/* New agents see the main job explained first. After that the day's work leads, and "Шинэ зар оруулах"
          stays in the menu (side menu, or the bottom bar on phones). */}
      {empty && <section className="card journey">
        <div className="journey-text">
          <h2>Зараа Facebook, Instagram-д гаргах</h2>
          <ol className="journey-steps row">
            <li><span className="n">1</span><div><strong>Зар оруулах</strong><span>Зураг, үнэ, дүүрэг. 3–4 минут.</span></div></li>
            <li><span className="n">2</span><div><strong>«Нийтлэх» дарах</strong><span>Сүүлийн алхам дээрх ганц товч.</span></div></li>
            <li><span className="n">3</span><div><strong>Систем өөрөө нийтэлнэ</strong><span>Facebook хуудас, Instagram-д. Ихэвчлэн 30 минутад.</span></div></li>
          </ol>
        </div>
        <Link href="/dashboard/listings/new" className="btn primary journey-cta">
          <Icon name="plus" /> Шинэ зар оруулах
        </Link>
      </section>}

      {saveErr && <p className="note err-note">{saveErr}</p>}
      {undo && (
        <p className="toast" role="status">
          {undo.text}{" "}
          <button className="link" onClick={undo.back}>Буцаах</button>
        </p>
      )}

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
                  <button className="btn-sm" onClick={() => setStatus(v, "done")}>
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
              {o.today.tasks.map((t) => (
                <li key={t.id}>
                  <span className={t.overdue ? "agenda-time late" : "agenda-time"}>{t.overdue ? "Хоцорсон" : "—"}</span>
                  <span className="agenda-icon green"><Icon name="todo" /></span>
                  <div className="agenda-body">
                    <strong>{t.text}</strong>
                    <span className="muted">Хийх ажил</span>
                  </div>
                  <button className="btn-sm" onClick={() => setTaskDone(t, true)}>
                    <Icon name="check" size={14} /> Хийсэн
                  </button>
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
            <Link href="/dashboard/viewings" className="muted small">Бүгдийг харах</Link>
          </div>
          {o.upcoming.length === 0 ? (
            <p className="empty-line">
              Ирэх 7 хоногт товлосон үзлэг алга. <Link href="/dashboard/viewings?new=1">Үзлэг товлох</Link>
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

      <ShareTask s={o.sharing} />

      {/* Where each listing is right now, in plain words. Each tile opens the matching list. */}
      {!empty && (
        <section className="status-tiles">
          <Link href="/dashboard/listings?status=draft" className="status-tile s-draft">
            <strong>{o.counts.draft}</strong>
            <span>Ноорог</span>
            <small>{o.counts.draft ? "Дуусгаад «Нийтлэх» дарна уу" : "Дутуу зар алга"}</small>
          </Link>
          <Link href="/dashboard/listings?status=ready" className="status-tile s-ready">
            <strong>{o.counts.ready}</strong>
            <span>Удахгүй нийтлэгдэнэ</span>
            <small>Систем өөрөө нийтэлнэ</small>
          </Link>
          <Link href="/dashboard/listings?status=posted" className="status-tile s-posted">
            <strong>{o.counts.posted}</strong>
            <span>Facebook-т гарсан</span>
            <small>Одоо харагдаж байгаа</small>
          </Link>
          <Link href="/dashboard/listings?status=sold" className="status-tile s-sold">
            <strong>{o.counts.sold}</strong>
            <span>Зарагдсан</span>
            <small>Пост нь автоматаар устна</small>
          </Link>
        </section>
      )}

      <section className="kpis">
        <Spot>
          <Link href="/dashboard/clients" className="kpi">
            <span className="kpi-label">Идэвхтэй үйлчлүүлэгч</span>
            <strong><RollCount to={o.counts.openClients} mode="roll" duration={1.2} delay={0.08} /></strong>
            <span className="kpi-sub">Энэ долоо хоногт +{o.counts.newClientsWeek}</span>
          </Link>
        </Spot>
        <Spot>
          <Link href="/dashboard/viewings" className="kpi">
            <span className="kpi-label">Үзлэг (7 хоногт)</span>
            <strong><RollCount to={o.counts.viewingsWeek} mode="roll" duration={1.2} delay={0.16} /></strong>
            <span className="kpi-sub">Өнөөдөр {o.today.viewings.length}</span>
          </Link>
        </Spot>
        <Spot>
          <Link href="/dashboard/goal" className="kpi accent">
            <span className="kpi-label">Энэ сарын шимтгэл</span>
            {/* Money keeps the local counter: React Bits CountUp can't print "1,2 сая ₮". */}
            <strong><CountUp value={o.money.commissionMonth} format={moneyShort} /></strong>
            <span className="kpi-sub">
              {o.money.commissionMonthUsd > 0 && <>+ {moneyShort(o.money.commissionMonthUsd, "USD")} · </>}
              {o.money.goalMonth
                ? `Зорилгын ${Math.floor((o.money.commissionMonth / o.money.goalMonth) * 100)}%`
                : <>Энэ жил {moneyShort(o.money.commissionYear)} · {o.money.dealsYear} гэрээ</>}
            </span>
          </Link>
        </Spot>
      </section>

      {o.recentListings.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Сүүлд шинэчилсэн зарууд</h2>
            <Link href="/dashboard/listings" className="muted small">Бүгдийг харах</Link>
          </div>
          {/* Expanding cards: on wide screens with a mouse, the hovered card widens and shows its photo. */}
          <ul className="mini-listings">
            {o.recentListings.map((l) => (
              <li key={l.id}>
                <Link href={`/dashboard/listings/${l.id}`}>
                  {l.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/uploads/${l.images[0]}`} alt="" />
                  ) : (
                    <span className="noimg-sm"><Icon name="building" /></span>
                  )}
                  <div>
                    <strong>{l.title}</strong>
                    <span className="muted small">{formatPrice(l.price, l.currency) || "Үнэ тодорхойгүй"}</span>
                    <span className={`status s-${l.status}`}>{STATUS_LABEL[l.status]}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// Today's sharing: progress towards the daily goal and the listings to share next.
function ShareTask({ s }: { s: Overview["sharing"] }) {
  const done = s.doneToday >= s.goal;
  const pct = Math.min(100, Math.round((s.doneToday / s.goal) * 100));
  if (s.groups === 0 && s.next.length === 0 && s.doneToday === 0) {
    return (
      <section className="card share-task">
        <div className="share-task-head">
          <div>
            <h2><Icon name="share" /> ФБ Группуудад хуваалцах</h2>
            <p className="muted">Зар тавьдаг Facebook группуудаа нэмчихвэл өдөр бүр аль зарыг хаана хуваалцахыг энд харуулна.</p>
          </div>
          <Link href="/dashboard/groups" className="btn primary"><Icon name="plus" /> Групп нэмэх</Link>
        </div>
      </section>
    );
  }
  return (
    <section className={done ? "card share-task done" : "card share-task"}>
      <div className="share-task-head">
        <div>
          <h2><Icon name="share" /> {done ? "Өнөөдрийн хуваалцах ажил дууслаа" : `Өнөөдөр ${s.goal} группт хуваалцаарай`}</h2>
          <p className="muted">
            {s.doneToday} / {s.goal} хийсэн{done && s.next.length > 0 ? ". Илүү хуваалцвал илүү олон хүн харна." : ""}
          </p>
        </div>
        <div className="share-task-side">
          <div className="share-meter" role="progressbar" aria-valuemin={0} aria-valuemax={s.goal} aria-valuenow={s.doneToday}>
            <span style={{ width: `${pct}%` }} />
          </div>
          {s.next.length > 0 && (
            <Link href="/dashboard/share" className="btn primary sm"><Icon name="share" size={14} /> Одоо хуваалцах</Link>
          )}
        </div>
      </div>
      {s.next.length > 0 ? (
        <ul className="share-next">
          {s.next.map((l) => (
            <li key={l.id}>
              <Link href={`/dashboard/listings/${l.id}/share`}>
                {l.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/uploads/${l.image}`} alt="" />
                ) : (
                  <span className="noimg"><Icon name="building" size={18} /></span>
                )}
                <span className="t">
                  <strong>{l.title}</strong>
                  <small className="muted">{l.openGroups} группт хуваалцаагүй</small>
                </span>
                <span className="btn primary sm">Хуваалцах</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">
          {s.groups === 0 ? (
            <>Хуваалцах групп алга. <Link href="/dashboard/groups">Групп нэмэх</Link></>
          ) : (
            "Идэвхтэй бүх зараа сүүлийн 7 хоногт бүх группт хуваалцсан байна."
          )}
        </p>
      )}
      {s.groups > 0 && <ReminderSetting />}
    </section>
  );
}
