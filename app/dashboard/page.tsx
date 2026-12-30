"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Chat } from "@/lib/chats";
import { dayLabel, timeOf } from "@/lib/format";
import { Robot } from "../components/Robot";
import { Day, hello, type DayData } from "./Day";
import { Icon, type IconName } from "./Icon";
import { Loading } from "./Loading";
import { Face, Photo, still } from "./ui";

type ViewingRow = { id: string; at: string; listingId: string; listingTitle: string; listingImage: string | null; listingPlace: string; clientId: string; clientName: string; clientPhone: string };
type Overview = {
  agent: { name: string };
  counts: Record<"draft" | "ready" | "posted" | "sold" | "activeListings" | "openClients", number>;
  today: {
    viewings: ViewingRow[];
    followUps: { id: string; name: string; phone: string; nextFollowUp: string; overdue: boolean }[];
    drafts: { id: string; title: string }[];
  };
  upcoming: ViewingRow[];
  sharing: { goal: number; doneToday: number; groups: number; next: { id: string; title: string; image: string | null; openGroups: number }[] };
  day: DayData;
  waiting: Chat[];
  stuckPosts: number;
  botOn: boolean;
  score: number;
};

// One thing left to do. `save(true)` marks it done on the server, `save(false)` takes that back.
type Job = { id: string; mark: React.ReactNode; title: string; note: string; act?: React.ReactNode; save?: (done: boolean) => Promise<Response> };
const SHOWN = 4;

const send = (url: string, method: string, body: unknown) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = (phone: string) => <a className="pill go" href={`tel:${phone}`}><Icon name="phone" size={20} /> {phone}</a>;
const go = (href: string, text: string) => <Link className="pill go" href={href}>{text}</Link>;
const badge = (icon: IconName) => <span className="job-icon"><Icon name={icon} size={28} /></span>;

function jobsOf(o: Overview, next: ViewingRow | null): Job[] {
  const jobs: Job[] = o.waiting.map((c) => ({
    id: `chat-${c.pageId}-${c.senderId}`,
    mark: <Face name={c.name} id={c.senderId} size={56} />,
    title: `${c.name} тантай ярихыг хүссэн`,
    note: c.last ? `Чатботоор: «${c.last.length > 80 ? `${c.last.slice(0, 79)}…` : c.last}»` : "Чатботоор бичсэн",
    act: c.phone ? call(c.phone) : go(`/dashboard/bot?chat=${c.pageId}.${c.senderId}`, "Чат үзэх"),
    save: (done) => send("/api/bot/handoffs", done ? "DELETE" : "POST", { pageId: c.pageId, senderId: c.senderId, asked: true }),
  }));
  if (o.stuckPosts > 0) jobs.unshift({
    id: "stuck-posts", mark: badge("alert"), title: `${o.stuckPosts} зар Facebook-т гараагүй байна`,
    note: "Танаас нэг зүйл хэрэгтэй. Шалтгааныг нь харна уу.", act: go("/dashboard/facebook", "Харах"),
  });
  for (const c of o.today.followUps) jobs.push({
    id: `call-${c.id}`,
    mark: <Face name={c.name} id={c.id} size={56} />,
    title: `${c.name} руу залгах`,
    note: c.overdue ? `${dayLabel(c.nextFollowUp)} залгах байсан` : `Өнөөдөр ${timeOf(c.nextFollowUp)}`,
    act: c.phone ? call(c.phone) : go(`/dashboard/clients/${c.id}`, "Нээх"),
    save: (done) => send(`/api/clients/${c.id}`, "PATCH", { nextFollowUp: done ? null : c.nextFollowUp }),
  });
  for (const v of o.today.viewings) if (v !== next) {
    const past = new Date(v.at).getTime() < Date.now();
    jobs.push({
      id: `viewing-${v.id}`,
      mark: v.listingImage ? <Photo name={v.listingImage} className="job-photo" /> : badge("calendar"),
      title: past ? `${timeOf(v.at)}-ийн үзлэг болсон уу?` : `Үзлэг, ${timeOf(v.at)}`,
      note: [v.clientName, v.listingTitle].filter(Boolean).join(", "),
      act: v.clientPhone ? call(v.clientPhone) : go("/dashboard/viewings", "Нээх"),
      save: (done) => send(`/api/viewings/${v.id}`, "PATCH", { status: done ? "done" : "scheduled" }),
    });
  }
  const s = o.sharing;
  const left = s.goal - s.doneToday;
  if (left > 0 && s.next[0]) jobs.push({
    id: "share",
    mark: s.next[0].image ? <Photo name={s.next[0].image} className="job-photo" /> : badge("share"),
    title: `Зараа ${left} группт тавих`,
    note: "Facebook үүнийг автоматаар хийлгэдэггүй. Текст, зураг бэлэн.",
    act: go("/dashboard/share", "Группт тавих"),
  });
  for (const d of o.today.drafts) jobs.push({
    id: `draft-${d.id}`, mark: badge("edit"), title: d.title, note: "Дутуу зар. Дуусгаад «Нийтлэх» дарна уу.",
    act: go(`/dashboard/listings/${d.id}`, "Дуусгах"),
  });
  return jobs;
}

export default function HomePage() {
  const [o, setO] = useState<Overview | null>(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [leaving, setLeaving] = useState("");
  const [all, setAll] = useState(false);
  // What was just marked done, so a wrong tap can be taken back.
  const [toast, setToast] = useState<{ text: string; back?: () => void } | null>(null);

  useEffect(() => {
    fetch(`/api/overview?tz=${new Date().getTimezoneOffset()}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setO(d);
      })
      .catch((e) => setErr(e instanceof TypeError ? "Ачаалж чадсангүй. Интернэтээ шалгаад дахин нээнэ үү." : (e as Error).message));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!o) return <Loading rows={4} />;

  async function mark(job: Pick<Job, "id" | "save">, finished: boolean) {
    setToast(null);
    if (finished) setLeaving(job.id);
    const r = await job.save!(finished).catch(() => null);
    if (finished && r?.ok && !still()) await new Promise((ok) => setTimeout(ok, 300));
    setLeaving("");
    if (!r?.ok) return setToast({ text: "Хадгалж чадсангүй. Интернэтээ шалгаад дахин дарна уу." });
    setDone((x) => (finished ? [...x, job.id] : x.filter((y) => y !== job.id)));
    if (finished) setToast({ text: "Болсон гэж тэмдэглэлээ.", back: () => mark(job, false) });
  }

  const open = (v: ViewingRow) => !done.includes(`viewing-${v.id}`);
  // The viewing to get ready for: the first one that hasn't been over for an hour, today or later this week.
  const next = [...o.today.viewings, ...o.upcoming].find((v) => open(v) && new Date(v.at).getTime() > Date.now() - 3_600_000) ?? null;
  const jobs = jobsOf(o, next).filter((j) => !done.includes(j.id));
  const empty = o.counts.activeListings + o.counts.draft + o.counts.sold === 0;

  return (
    <div className="screen">
      <div className="screen-body home-body">
        <section>
          <p className="hello">{hello()}, {o.agent.name.split(/\s+/)[0]}</p>
          {empty ? (
            <>
              <h1 className="h1">Эхний зараа оруулъя</h1>
              <ol className="first-steps">
                <li><strong>Зургаа сонгоно</strong>Зураг, дүүрэг, үнэ гурав хангалттай.</li>
                <li><strong>«Нийтлэх» дарна</strong>Би таны Facebook хуудсанд өөрөө тавина.</li>
                <li><strong>Чатботоо асаана</strong>Асуусан хүн бүрд би хариулж, танд дамжуулна.</li>
              </ol>
              <div className="first-go">
                {go("/dashboard/listings/new", "Шинэ зар оруулах")}
                <Link className="pill soft" href="/dashboard/bot">Чатбот асаах</Link>
              </div>
            </>
          ) : (
            <h1 className="h1">{jobs.length ? `Танд ${jobs.length} ажил үлдлээ` : done.length ? "Бүгдийг хийчихлээ" : "Өнөөдөр хийх ажил алга"}</h1>
          )}
          <ul className="jobs">
            {(all ? jobs : jobs.slice(0, SHOWN)).map((j) => (
              <li key={j.id} className={leaving === j.id ? "job leaving" : "job"}>
                {j.mark}
                <div className="job-text"><strong>{j.title}</strong><span>{j.note}</span></div>
                <div className="job-acts">
                  {j.act}
                  {j.save && <button type="button" className="pill soft" onClick={() => mark(j, true)} disabled={leaving !== ""}>Болсон</button>}
                </div>
              </li>
            ))}
          </ul>
          {!all && jobs.length > SHOWN && <button type="button" className="pill soft" onClick={() => setAll(true)}>Бусад {jobs.length - SHOWN} ажлыг харах</button>}
          {!empty && jobs.length === 0 && (
            <div className="rest"><Robot size={92} asleep /><p>{o.botOn ? "Шөнө ч би хариулж байя. Та амраарай." : "Чатботоо асаавал шөнө ч би хариулж байя."}</p></div>
          )}
        </section>
        <aside>
          {next && <NextViewing v={next} onDone={new Date(next.at).getTime() < Date.now() ? () => mark({ id: `viewing-${next.id}`, save: (d) => send(`/api/viewings/${next.id}`, "PATCH", { status: d ? "done" : "scheduled" }) }, true) : undefined} />}
          <Link href="/dashboard/kpi" className="kpi-peek">
            <span className="kpi-peek-house" aria-hidden="true">{Array.from({ length: 20 }, (_, i) => <i key={i} className={i < Math.round(o.score / 5) ? "on" : ""} />)}</span>
            <span>Энэ сарын оноо<strong>{o.score}<small> / 100</small></strong></span>
          </Link>
        </aside>
      </div>
      <Day data={o.day} botOn={o.botOn} />
      {toast && (
        <p className="toast say" role="status">
          <Robot size={40} still /> <span>{toast.text}</span>
          {toast.back && <button type="button" onClick={toast.back}>Буцаах</button>}
        </p>
      )}
    </div>
  );
}

// `onDone` is only passed once the viewing has started: before that it can't have happened yet.
function NextViewing({ v, onDone }: { v: ViewingRow; onDone?: () => void }) {
  return (
    <section className={v.listingImage ? "next-view" : "next-view plain"} aria-label="Дараагийн үзлэг">
      {v.listingImage && <Link href={`/dashboard/listings/${v.listingId}`} aria-label={v.listingTitle}><Photo name={v.listingImage} /></Link>}
      <div>
        <p><strong>{dayLabel(v.at)} {timeOf(v.at)}-д үзлэг</strong>{[v.clientName, v.listingTitle, v.listingPlace].filter(Boolean).slice(0, 2).join(", ")}</p>
        {onDone && <button type="button" className="round soft" onClick={onDone} aria-label="Үзлэг болсон"><Icon name="check" size={24} /></button>}
        {v.clientPhone
          ? <a className="round go" href={`tel:${v.clientPhone}`} aria-label={`${v.clientName} руу залгах`}><Icon name="phone" size={24} /></a>
          : <Link className="round go" href="/dashboard/viewings" aria-label="Үзлэгүүдээ харах"><Icon name="calendar" size={24} /></Link>}
      </div>
    </section>
  );
}
