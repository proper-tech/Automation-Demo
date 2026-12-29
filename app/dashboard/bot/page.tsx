"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Chat, ChatMessage } from "@/lib/chats";
import { dayLabel, timeOf } from "@/lib/format";
import { Robot } from "../../components/Robot";
import { Select } from "../../components/Select";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { BigSwitch, Face, Photo } from "../ui";
import { api, json } from "./api";

type Page = { id: string; name: string; active: boolean; lastError: string | null };
type Chats = { chats: Chat[]; today: { answers: number; clients: number; phones: number } };
type Talk = { messages: ChatMessage[]; url: string | null; snippet: string };

const SETTINGS = "/dashboard/bot/settings";
const REFRESH_MS = 20_000;
const keyOf = (c: Pick<Chat, "pageId" | "senderId">) => `${c.pageId}.${c.senderId}`;
const LABEL = { waiting: "Таныг хүлээж байна", agent: "Та өөрөө хариулж байна" };

export default function ChatsPage() {
  const [pages, setPages] = useState<Page[] | null>(null);
  const [pageId, setPageId] = useState("");
  const [data, setData] = useState<Chats | null>(null);
  const [picked, setPicked] = useState("");
  const [talk, setTalk] = useState<{ key: string; data: Talk } | null>(null);
  const [reachable, setReachable] = useState(true); // false: Facebook has no way to send messages here yet
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const pane = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        api<{ pages: Page[] }>("/api/bot/pages"),
        api<Chats>(`/api/bot/chats?tz=${new Date().getTimezoneOffset()}`),
      ]);
      setPages(p.pages);
      setPageId((cur) => (p.pages.some((x) => x.id === cur) ? cur : p.pages[0]?.id ?? ""));
      setData(c);
      setLoadErr("");
    } catch (e) {
      setLoadErr(e instanceof TypeError ? "Ачаалж чадсангүй. Интернэтээ шалгана уу." : (e as Error).message);
    }
  }, []);

  // New messages arrive while the page is open, and while the agent answers in Messenger.
  useEffect(() => {
    setPicked(new URLSearchParams(window.location.search).get("chat") ?? "");
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
    window.addEventListener("focus", load);
    return () => { clearInterval(id); window.removeEventListener("focus", load); };
  }, [load]);

  useEffect(() => {
    api<{ botReady: boolean }>("/api/auth/config").then((c) => setReachable(c.botReady)).catch(() => undefined);
  }, []);

  const chat = data?.chats.find((c) => keyOf(c) === picked) ?? data?.chats[0];
  const key = chat ? keyOf(chat) : "";
  const at = chat?.at;
  useEffect(() => {
    if (!key) return;
    let stale = false;
    const [p, s] = key.split(".");
    api<Talk>(`/api/bot/chats?pageId=${encodeURIComponent(p)}&senderId=${encodeURIComponent(s)}`)
      .then((d) => !stale && setTalk({ key, data: d }))
      .catch((e) => {
        if (stale) return;
        setErr((e as Error).message);
        setTalk((t) => (t?.key === key ? t : { key, data: { messages: [], url: null, snippet: "" } })); // keep what is already on screen
      });
    return () => { stale = true; };
  }, [key, at]); // read again when this person writes something new

  const count = talk?.key === key ? talk.data.messages.length : 0;
  useEffect(() => { pane.current?.scrollTo({ top: pane.current.scrollHeight }); }, [key, count]);

  if (loadErr && !data) return <div className="page"><p className="note err-note">{loadErr}</p></div>;
  if (!pages || !data) return <Loading rows={3} />;

  const page = pages.find((p) => p.id === pageId);
  const waiting = data.chats.filter((c) => c.state === "waiting").length;
  const on = pages.some((p) => p.active);
  const t = data.today;

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setErr("");
    try {
      await work();
      await load();
    } catch (e) {
      // A network failure comes in English; everything the app says itself is in Mongolian.
      const said = (e as Error).message;
      setErr(/[а-яөү]/i.test(said) ? said : "Болсонгүй. Facebook эсвэл интернэтийн холболт тасарсан байж магадгүй. Дахин дарна уу.");
    }
    setBusy(false);
  }
  const toggle = (next: boolean) => act(() => api("/api/bot", json("POST", { pageId, action: next ? "activate" : "deactivate" })));
  const hand = (c: Chat, toAgent: boolean) => act(() => api("/api/bot/handoffs", json(toAgent ? "POST" : "DELETE", { pageId: c.pageId, senderId: c.senderId })));

  // Answers from today prove that messages do arrive, whatever the settings here say.
  const cut = on && !reachable && !t.answers;
  const title = !pages.length ? "Би таны оронд хариулж чадна"
    : waiting ? `${waiting} хүн таныг хүлээж байна`
    : !on ? "Би амарч байна"
    : cut ? "Чатбот мессеж хүлээн авахгүй байна"
    : data.chats.some((c) => c.unanswered && c.state === "bot") ? "Би хариулж чадаагүй мессеж байна" : data.chats.length ? "Би бүгдэд нь хариулж байна" : "Би бэлэн, хүн бичихийг хүлээж байна";
  const line = !pages.length ? "Facebook хуудсаа холбоход Messenger-ээр бичсэн хүн бүрд өдөр шөнөгүй хариулна."
    : t.answers || t.clients ? `Өнөөдөр ${t.answers} удаа хариулж, ${t.clients} шинэ үйлчлүүлэгч бүртгэж, ${t.phones} утас авсан`
    : cut ? "Facebook-ийн холболт дутуу байна. Админдаа хэлээрэй."
    : on ? "Өнөөдөр хараахан хариулсан мессеж алга" : "Унтраалттай үед хэнд ч хариулахгүй";
  const shown = talk?.key === key ? talk.data : null;

  return (
    <div className="screen">
      <section className="band chat">
        <div className="band-row">
          <div className="band-title">
            <Robot size={96} asleep={pages.length > 0 && (!on || cut)} />
            <div><h1>{title}</h1><p>{line}</p></div>
          </div>
          {page && (
            <div className="band-side">
              {pages.length > 1 && <Select aria-label="Хуудас" value={pageId} onChange={setPageId} options={pages.map((p) => ({ value: p.id, label: p.name }))} />}
              <BigSwitch on={page.active} onChange={toggle} disabled={busy} label={page.active ? "Чатбот асаалттай" : "Чатбот унтраалттай"} />
              <Link className="band-link" href={SETTINGS}><Icon name="settings" size={20} /> Хариултаа тохируулах</Link>
            </div>
          )}
        </div>
        {(err || page?.lastError) && (
          <p className="band-err" role="alert">{err || "Чатбот сүүлд хариулж чадсангүй."} <Link href={SETTINGS}>Тохиргоо нээх</Link></p>
        )}
      </section>

      {!pages.length ? (
        <div className="screen-body">
          <h2 className="h2">Эхлэхэд гурван алхам</h2>
          <ol className="first-steps">
            <li><strong>Facebook хуудсаа холбоно</strong>Нэг удаа нэвтэрч, хуудсаа сонгоно.</li>
            <li><strong>Мэдээллээ бичнэ</strong>Би зөвхөн таны бичсэн мэдээлэл, заруудаас хариулна.</li>
            <li><strong>Асаана</strong>Хүн тантай ярихыг хүсвэл энд харагдана.</li>
          </ol>
          <Link className="pill chat-go" href={SETTINGS}>Хуудсаа холбох</Link>
        </div>
      ) : !chat ? (
        <div className="screen-body"><div className="rest"><Robot size={92} asleep={!on} /><p>{on ? "Messenger-ээр бичсэн хүн бүр энд харагдана." : "Чатботоо асаавал Messenger-ээр бичсэн хүн бүр энд харагдана."}</p></div></div>
      ) : (
        <div className="screen-body talks">
          <div className="people">
            {data.chats.map((c) => (
              <button key={keyOf(c)} type="button" className={`person ${c.state}`} aria-pressed={c === chat} onClick={() => { setPicked(keyOf(c)); setErr(""); }}>
                <Face name={c.name} id={c.senderId} />
                <span><strong>{c.name}</strong><small>{c.state !== "bot" ? LABEL[c.state] : c.unanswered ? `Бот хариулаагүй: ${c.last}` : c.last || "Бот хариулж байна"}</small></span>
                {c.state === "waiting" && <i className="ring" />}
              </button>
            ))}
          </div>
          <section className="talk" aria-label={`${chat.name}, яриа`}>
            <header>
              <strong>{chat.name}</strong>
              {chat.clientId && <Link href={`/dashboard/clients/${chat.clientId}`}>Үйлчлүүлэгчийн хуудас</Link>}
            </header>
            <div className="talk-lines" ref={pane} tabIndex={0}>
              {!shown && <p className="talk-note">Ачаалж байна…</p>}
              {shown?.messages.map((m, i) => {
                const newDay = i === 0 || dayLabel(m.at) !== dayLabel(shown.messages[i - 1].at);
                return (
                  <div key={m.id} className={`line ${m.role}`}>
                    {newDay && <p className="talk-note">{dayLabel(m.at)}</p>}
                    {m.text && <p className="line-text">{m.text}</p>}
                    {m.cards.length > 0 && (
                      <div className="line-cards">
                        {m.cards.map((k) => (
                          <Link key={k.id} href={`/dashboard/listings/${k.id}`}><Photo name={k.image} /><span>{k.title}</span></Link>
                        ))}
                      </div>
                    )}
                    <time dateTime={m.at}>{timeOf(m.at)}</time>
                  </div>
                );
              })}
              {shown && shown.messages.length === 0 && <p className="talk-note">{shown.snippet ? `Сүүлийн мессеж: «${shown.snippet}»` : "Хадгалсан яриа алга. Бүтнээр нь Messenger дээрээс харна уу."}</p>}
            </div>
            <footer>
              {chat.state === "waiting" && <p>Бот энэ хүнд хариулахаа түр зогсоосон.</p>}
              {chat.state === "bot" && chat.unanswered && <p>Сүүлийн мессежид бот хариулаагүй. Messenger дээрээс өөрөө хариулна уу.</p>}
              {chat.state === "agent" && <p>Та Messenger дээр хариулж байна. Дуусаад ботыг асаагаарай.</p>}
              <div>
                {chat.phone && <a className={chat.state === "bot" ? "pill plain" : "pill chat-go"} href={`tel:${chat.phone}`}><Icon name="phone" size={20} /> {chat.phone}</a>}
                {shown?.url && <a className={chat.state === "bot" || chat.phone ? "pill plain" : "pill chat-go"} href={shown.url} target="_blank" rel="noreferrer">Messenger дээр нээх</a>}
                {chat.state === "bot"
                  ? <button type="button" className="pill chat-go" onClick={() => hand(chat, true)} disabled={busy}>Би өөрөө хариулъя</button>
                  : <button type="button" className="pill plain" onClick={() => hand(chat, false)} disabled={busy}>Ботыг буцааж асаах</button>}
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
