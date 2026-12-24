"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Listing } from "@/lib/listings";
import { STAGE_LABEL } from "@/lib/crmLabels";
import { dateTime, dayLabel, moneyShort, timeOf } from "@/lib/format";
import { STATUS_LABEL, formatPrice } from "@/lib/postText";
import { ReminderSetting } from "./ShareReminder";
import { Icon } from "./Icon";
import { Loading } from "./Loading";

type ViewingRow = { id: string; at: string; listingId: string; listingTitle: string; listingImage: string | null; listingPlace: string; clientId: string; clientName: string; clientPhone: string };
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
  // The viewing to get ready for: the first one that hasn't been over for an hour, today or later this week.
  const next = [...o.today.viewings, ...o.upcoming].find((v) => new Date(v.at).getTime() > Date.now() - 3_600_000) ?? null;
  const nextIsToday = next !== null && o.today.viewings.includes(next);
  const todayViewings = o.today.viewings.filter((v) => v !== next);
  const upcoming = o.upcoming.filter((v) => v !== next);
  const todayRows = todayViewings.length + o.today.followUps.length + o.today.tasks.length + o.today.drafts.length;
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

      {next && <NextViewing v={next} onDone={nextIsToday ? () => setStatus(next, "done") : undefined} />}

      <div className="home-cols">
        <div className="home-main">
          <section className="card">
            <div className="card-head">
              <h2>{nextIsToday ? "Өнөөдрийн бусад ажил" : "Өнөөдөр"}</h2>
            </div>
            {todayRows === 0 ? (
              <p className="empty-line">{nextIsToday ? "Өөр товлосон ажил алга." : "Өнөөдөр товлосон үзлэг, залгах үйлчлүүлэгч алга."}</p>
            ) : (
              <ul className="agenda">
                {todayViewings.map((v) => (
                  <li key={v.id}>
                    <span className="agenda-time">{timeOf(v.at)}</span>
                    <div className="agenda-body">
                      <strong>Үзлэг: {v.listingTitle}</strong>
                      {v.clientName && (
                        <span className="muted">
                          {v.clientName}
                          {v.clientPhone && <>, <a href={`tel:${v.clientPhone}`}>{v.clientPhone}</a></>}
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
                    <span className={t.overdue ? "agenda-time late" : "agenda-time word"}>{t.overdue ? "Хоцорсон" : "Өнөөдөр"}</span>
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
                    <span className="agenda-time word">Ноорог</span>
                    <div className="agenda-body">
                      <strong>{d.title}</strong>
                      <span className="muted">Дуусгаад «Нийтлэх» дарна уу</span>
                    </div>
                    <Link className="btn-sm" href={`/dashboard/listings/${d.id}`}>Үргэлжлүүлэх</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ShareTask s={o.sharing} />

          {o.recentListings.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2>Сүүлд шинэчилсэн зарууд</h2>
                <Link href="/dashboard/listings" className="small">Бүгдийг харах</Link>
              </div>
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

        <div className="home-side">
          <section className="card later">
            <div className="card-head">
              <h2>{next && !nextIsToday ? "Дараагийн өдрүүдэд" : "Ойрын үзлэгүүд"}</h2>
              <Link href="/dashboard/viewings" className="small">Бүгдийг харах</Link>
            </div>
            {upcoming.length === 0 ? (
              <p className="empty-line">
                Ирэх 7 хоногт {next && !nextIsToday ? "өөр " : ""}товлосон үзлэг алга. <Link href="/dashboard/viewings?new=1">Үзлэг товлох</Link>
              </p>
            ) : (
              <ul className="agenda stacked">
                {upcoming.map((v) => (
                  <li key={v.id}>
                    <div className="agenda-body">
                      <span className="agenda-date">{dateTime(v.at)}</span>
                      <strong>{v.listingTitle}</strong>
                      {v.clientName && <span className="muted">{v.clientName}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Where each listing is right now, in plain words. Each row opens the matching list. */}
          {!empty && (
            <section className="card">
              <div className="card-head">
                <h2>Зарууд хаана явна</h2>
              </div>
              <ul className="stock">
                <StockRow status="draft" n={o.counts.draft} label="Ноорог" note={o.counts.draft ? "Дуусгаад «Нийтлэх» дарна уу" : "Дутуу зар алга"} />
                <StockRow status="ready" n={o.counts.ready} label="Удахгүй нийтлэгдэнэ" note="Систем өөрөө нийтэлнэ" />
                <StockRow status="posted" n={o.counts.posted} label="Facebook-т гарсан" note="Одоо харагдаж байгаа" />
                <StockRow status="sold" n={o.counts.sold} label="Зарагдсан" note="Пост нь автоматаар устна" />
              </ul>
            </section>
          )}

          {!empty && (
            <section className="card earn">
              <h2>Энэ сарын шимтгэл</h2>
              <p className="earn-sum">
                {moneyShort(o.money.commissionMonth)}
                {o.money.commissionMonthUsd > 0 && <> + {moneyShort(o.money.commissionMonthUsd, "USD")}</>}
              </p>
              <p className="small">
                <Link href="/dashboard/goal">
                  {o.money.goalMonth ? `Сарын зорилгын ${Math.floor((o.money.commissionMonth / o.money.goalMonth) * 100)}%` : "Сарын зорилго тавих"}
                </Link>
              </p>
              <dl>
                <div><dt>Энэ жил, {o.money.dealsYear} гэрээ</dt><dd>{moneyShort(o.money.commissionYear)}</dd></div>
                <div><dt>Зарж буй байруудын нийт үнэ</dt><dd>{moneyShort(o.money.pipelineValue)}</dd></div>
                <div><dt><Link href="/dashboard/clients">Идэвхтэй үйлчлүүлэгч</Link></dt><dd>{o.counts.openClients}</dd></div>
                <div><dt><Link href="/dashboard/viewings">Үзлэг, 7 хоногт</Link></dt><dd>{o.counts.viewingsWeek}</dd></div>
              </dl>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

// The next place to be: the property's photo, and the time on a yellow plate like a house number.
// `onDone` is only passed on the day itself; a viewing later in the week can't have happened yet.
function NextViewing({ v, onDone }: { v: ViewingRow; onDone?: () => void }) {
  return (
    <section className={v.listingImage ? "next-up" : "next-up no-photo"} aria-label="Дараагийн үзлэг">
      {v.listingImage && (
        <Link href={`/dashboard/listings/${v.listingId}`} className="next-photo" tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/uploads/${v.listingImage}`} alt="" />
        </Link>
      )}
      <div className="next-body">
        <p className="next-when">
          <time dateTime={v.at} className="plate">{timeOf(v.at)}</time>
          <span>Дараагийн үзлэг<strong>{dayLabel(v.at)}</strong></span>
        </p>
        <h2><Link href={`/dashboard/listings/${v.listingId}`}>{v.listingTitle}</Link></h2>
        {v.listingPlace && <p className="next-place"><Icon name="map" size={18} /> {v.listingPlace}</p>}
        {v.clientName && <p className="next-place"><Icon name="users" size={18} /> {v.clientName}</p>}
        <div className="next-actions">
          {v.clientPhone && <a className="btn next-call" href={`tel:${v.clientPhone}`}><Icon name="phone" /> {v.clientPhone}</a>}
          {onDone
            ? <button className="btn next-quiet" onClick={onDone}><Icon name="check" /> Болсон</button>
            : <Link className="btn next-quiet" href="/dashboard/viewings">Үзлэгүүдээ харах</Link>}
        </div>
      </div>
    </section>
  );
}

function StockRow({ status, n, label, note }: { status: Listing["status"]; n: number; label: string; note: string }) {
  return (
    <li>
      <Link href={`/dashboard/listings?status=${status}`}>
        <span className={`dot s-${status}`} />
        <span className="stock-text"><strong>{label}</strong><small>{note}</small></span>
        <span className="stock-n">{n}</span>
      </Link>
    </li>
  );
}

// Today's sharing: progress towards the daily goal and the listings to share next.
function ShareTask({ s }: { s: Overview["sharing"] }) {
  const done = s.doneToday >= s.goal;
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
            {Array.from({ length: s.goal }, (_, i) => <span key={i} className={i < s.doneToday ? "on" : ""} />)}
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
                <span className="btn soft sm">Хуваалцах</span>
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
