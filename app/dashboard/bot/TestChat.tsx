"use client";

import { Fragment, useState } from "react";
import type { BotConfig } from "@/lib/botConfig";
import type { Card } from "@/lib/botSearch";
import { api, explainError, json } from "./api";

type Line = { who: "me" | "bot" | "err"; text: string; cards?: Card[] };

// Ask the AI a question with the settings on screen, saved or not. Nothing goes to Facebook.
export function TestChat({ pageId, config, credits }: { pageId: string; config: BotConfig; credits: number }) {
  const [text, setText] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    setBusy(true);
    setLines((l) => [...l.slice(-6), { who: "me", text: q }]);
    try {
      const r = await api<{ reply: string; cards: Card[] }>("/api/bot/test", json("POST", { pageId, config, text: q }));
      setLines((l) => [...l, { who: "bot", text: r.reply, cards: r.cards }]);
    } catch (e) {
      setLines((l) => [...l, { who: "err", text: explainError((e as Error).message).text }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="test-chat">
      <span className="bot-label">Туршиж үзэх</span>
      <p className="muted small">
        Үйлчлүүлэгч шиг асуугаад үзээрэй. Facebook руу юу ч илгээхгүй.
        {config.aiKey !== "own" && ` Асуулт бүр ${credits} кредит.`}
      </p>
      {(lines.length > 0 || busy) && (
        <div className="test-lines" aria-live="polite">
          {lines.map((l, i) => (
            <Fragment key={i}>
              <p className={`bubble ${l.who}`}>{l.text}</p>
              {l.cards && l.cards.length > 0 && (
                <div className="test-cards">
                  {l.cards.map((c) => (
                    <a key={c.url} href={c.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {c.image ? <img src={c.image} alt="" /> : <span className="no-photo">Зураггүй</span>}
                      <strong>{c.title}</strong>
                      <span>{c.subtitle}</span>
                    </a>
                  ))}
                </div>
              )}
            </Fragment>
          ))}
          {busy && <p className="bubble bot">…</p>}
        </div>
      )}
      <form className="key-row" onSubmit={ask}>
        <input type="text" maxLength={500} placeholder={config.listingsEnabled ? "Жишээ: hotiin tov 100-500 say bair" : "Жишээ: hurgelt hed ve?"} aria-label="Туршилтын асуулт" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="ghost" disabled={busy || !text.trim()}>
          Асуух
        </button>
      </form>
    </div>
  );
}
