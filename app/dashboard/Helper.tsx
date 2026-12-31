"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HELP, MASCOT, suggestions } from "@/lib/helpGuide";
import type { Role } from "@/lib/session";
import { Robot } from "../components/Robot";
import { api, json } from "./bot/api";
import { Icon } from "./Icon";

type Line = { me: string } | { ids: string[] } | { err: string };
const SEEN = "helper.seen";
const KEEP = 30; // lines

// The mascot in the bottom left corner. It explains how the app works and can't do or see anything else (lib/help.ts).
export function Helper({ role }: { role: Role }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // The invitation shows until the first time it is opened or closed.
  useEffect(() => {
    try { setHint(!localStorage.getItem(SEEN)); } catch { /* storage unavailable */ }
  }, []);
  function seen() {
    setHint(false);
    try { localStorage.setItem(SEEN, "1"); } catch { /* storage unavailable */ }
  }

  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
  }, [open]);
  // Show the start of the newest exchange, so a long answer is read from its first line.
  useEffect(() => {
    const all = pane.current?.querySelectorAll<HTMLElement>(".bubble.me");
    const last = all?.[all.length - 1];
    if (last) pane.current!.scrollTop = last.offsetTop - 12;
  }, [lines, busy]);

  const add = (...more: Line[]) => setLines((l) => [...l, ...more].slice(-KEEP));
  function close() {
    setOpen(false);
    button.current?.focus();
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    const last = lines.findLast((l) => "ids" in l && l.ids.length > 0);
    setText("");
    setBusy(true);
    add({ me: q });
    try {
      add(await api<{ ids: string[] }>("/api/help", json("POST", { text: q, previous: last && "ids" in last ? last.ids[0] : "" })));
    } catch (e) {
      const said = (e as Error).message;
      add({ err: /[а-яөү]/i.test(said) ? said : "Болсонгүй. Интернэтээ шалгаад дахин асууна уу." });
    }
    setBusy(false);
  }

  const asked = lines.flatMap((l) => ("ids" in l ? l.ids : []));
  const chips = (
    <div className="helper-asks">
      {suggestions(role, path, asked).map((t) => <button key={t.id} type="button" onClick={() => add({ me: t.ask }, { ids: [t.id] })}>{t.ask}</button>)}
    </div>
  );

  return (
    <div className="helper" onKeyDown={(e) => { if (e.key === "Escape" && open) close(); }}>
      {open && (
        <section className="helper-box" id="helper" role="dialog" aria-label={`${MASCOT}, туслах робот`}>
          <header>
            <Robot size={46} still />
            <p><strong>{MASCOT}</strong>Апп-ыг яаж ашиглахыг зааж өгнө</p>
            <button type="button" className="round" onClick={close} aria-label="Хаах"><Icon name="close" size={22} /></button>
          </header>
          <div className="helper-lines" ref={pane} tabIndex={0} role="log" aria-label="Яриа">
            <p className="bubble bot">Сайн байна уу? Намайг {MASCOT} гэдэг. Юуг яаж хийхийг надаас асуугаарай.</p>
            {lines.map((l, i) => "me" in l ? <p key={i} className="bubble me">{l.me}</p>
              : "err" in l ? <p key={i} className="bubble err">{l.err}</p>
              : <Answer key={i} ids={l.ids} asked={before(lines, i)} onGo={() => { if (window.matchMedia("(max-width: 900px)").matches) setOpen(false); }} />)}
            {busy && <p className="bubble bot" aria-label="Хайж байна">…</p>}
            {!busy && chips}
          </div>
          <form onSubmit={ask}>
            <input ref={input} type="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Асуултаа бичнэ үү" aria-label="Асуултаа бичих" autoComplete="off" />
            <button className="round go" disabled={busy || !text.trim()} aria-label="Асуух"><Icon name="send" size={22} /></button>
          </form>
        </section>
      )}
      {hint && !open && (
        <p className="helper-hint">
          <button type="button" onClick={() => { seen(); setOpen(true); }}>Тусламж хэрэгтэй юу?</button>
          <button type="button" onClick={seen} aria-label="Санал болгохоо болих"><Icon name="close" size={16} /></button>
        </p>
      )}
      <button ref={button} type="button" className="helper-open" onClick={() => { seen(); setOpen((v) => !v); }} aria-expanded={open} aria-controls="helper" aria-label={`${MASCOT}: тусламж`} title={`${MASCOT}: тусламж`}>
        <Robot size={46} still={open} />
      </button>
    </div>
  );
}

const before = (lines: Line[], i: number) => { const l = lines[i - 1]; return l && "me" in l ? l.me : ""; };

function Answer({ ids, asked, onGo }: { ids: string[]; asked: string; onGo: () => void }) {
  const topics = ids.flatMap((id) => HELP.find((t) => t.id === id) ?? []);
  if (!topics.length) {
    return <p className="bubble bot">Үүнд хариулж чадахгүй нь. Би зөвхөн Агент Про-г яаж ашиглахыг мэднэ. Доорхоос сонгох эсвэл өөрөөр асуугаад үзээрэй. Болохгүй бол админдаа хандаарай.</p>;
  }
  return topics.map((t) => (
    <div key={t.id} className="bubble bot helper-answer">
      {t.ask !== asked && <strong>{t.ask}</strong>}
      <p>{t.text}</p>
      {t.steps && <ol>{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
      {t.link && <Link className="pill go" href={t.link.href} onClick={onGo}>{t.link.label}</Link>}
    </div>
  ));
}
