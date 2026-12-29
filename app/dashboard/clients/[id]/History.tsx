"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ClientChat } from "@/lib/chats";
import type { Client } from "@/lib/crm";
import { dateTime, timeOf } from "@/lib/format";
import { Robot } from "../../../components/Robot";
import { Icon } from "../../Icon";
import { Face, Photo } from "../../ui";
import { historyOf, type Entry, type Line } from "./entries";

const SHOWN = 6; // messages of one chat before "show earlier"
type Show = "all" | "notes" | "chat";

// Three voices, each with its own place, colour and name: the agent's notes, the person, the bot.
export function History({ client, chats }: { client: Client; chats: ClientChat[] }) {
  const all = useMemo(() => historyOf(client.notes, chats), [client.notes, chats]);
  const [show, setShow] = useState<Show>("all");
  const count = { all: all.length, chat: all.filter((e) => e.kind === "chat").length };
  const both = count.chat > 0 && count.chat < count.all;
  const list = both && show !== "all" ? all.filter((e) => (e.kind === "chat") === (show === "chat")) : all;

  if (!all.length) return <p className="empty-line">Тэмдэглэл, чат алга.</p>;
  return (
    <>
      {both && (
        <div className="seg hist-pick" role="group" aria-label="Юуг харуулах">
          {([["all", "Бүгд"], ["notes", "Миний тэмдэглэл"], ["chat", "Чат"]] as const).map(([k, label]) => (
            <button key={k} type="button" className={show === k ? "on" : ""} aria-pressed={show === k} onClick={() => setShow(k)}>{label}</button>
          ))}
        </div>
      )}
      <ul className="hist">
        {list.map((e) => (
          <li key={`${e.kind}${e.at}${e.kind === "chat" ? e.key ?? "old" : ""}`}>
            {e.kind === "chat" ? <Chat e={e} name={client.name} id={client.id} /> : (
              <article className={`hist-${e.kind}`}>
                <header><Icon name={e.kind === "note" ? "edit" : "building"} size={18} /><strong>{e.kind === "note" ? "Таны тэмдэглэл" : "Та байр санал болгосон"}</strong><time dateTime={e.at}>{dateTime(e.at)}</time></header>
                <p>{e.kind === "note" ? e.text : <a href={e.url} target="_blank" rel="noreferrer">{e.title}</a>}</p>
              </article>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Chat({ e, name, id }: { e: Extract<Entry, { kind: "chat" }>; name: string; id: string }) {
  const [open, setOpen] = useState(false);
  const hidden = open ? 0 : Math.max(0, e.lines.length - SHOWN);
  const lines = e.lines.slice(hidden);
  // The name is written once for messages in a row from the same side.
  const named = (l: Line, i: number) => i === 0 || lines[i - 1].role !== l.role;
  return (
    <article className="hist-chat">
      <header>
        <Icon name="chat" size={18} /><strong>Чатбот дээрх яриа</strong><time dateTime={e.at}>{dateTime(e.at)}</time>
      </header>
      {hidden > 0 && <button type="button" className="link" onClick={() => setOpen(true)}>Өмнөх {hidden} мессежийг харах</button>}
      {lines.map((l, i) => (
        <div key={i} className={`line ${l.role}`}>
          {named(l, i) && (l.role === "user"
            ? <span className="who"><Face name={name} id={id} size={28} /> {name}</span>
            : <span className="who">Бот хариулсан <Robot size={28} still /></span>)}
          {l.text && <p className="line-text">{l.text}</p>}
          {l.cards.length > 0 && (
            <div className="line-cards">
              {l.cards.map((k) => <Link key={k.id} href={`/dashboard/listings/${k.id}`}><Photo name={k.image} /><span>{k.title}</span></Link>)}
            </div>
          )}
          {l.at && lines[i + 1]?.role !== l.role && <time dateTime={l.at}>{timeOf(l.at)}</time>}
        </div>
      ))}
      {e.key ? <Link className="hist-more" href={`/dashboard/bot?chat=${e.key}`}>Чатбот хуудсанд нээх</Link>
        : <p className="hist-old">Ботын хариулт хадгалагдаагүй. Зөвхөн үйлчлүүлэгчийн бичсэнийг харуулж байна.</p>}
    </article>
  );
}
