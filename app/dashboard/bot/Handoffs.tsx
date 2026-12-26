"use client";

import { useCallback, useEffect, useState } from "react";
import { dateTime } from "@/lib/format";
import { api, json } from "./api";

type Chat = { senderId: string; until: string; name: string | null; snippet: string; url: string | null };

// Chats where a person asked for the agent and the bot went silent, each with a button to switch it back on.
export function Handoffs({ pageId, enabled }: { pageId: string; enabled: boolean }) {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ chats: Chat[] }>(`/api/bot/handoffs?pageId=${encodeURIComponent(pageId)}`);
      setChats(r.chats);
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [pageId]);

  // The agent answers in Messenger and comes back here, so the list is read again on return.
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  async function resume(c: Chat) {
    setBusy(c.senderId);
    setErr("");
    setDone("");
    try {
      await api("/api/bot/handoffs", json("DELETE", { pageId, senderId: c.senderId }));
      setChats((list) => list?.filter((x) => x.senderId !== c.senderId) ?? null);
      setDone(`${c.name ?? "Messenger хэрэглэгч"}: бот аслаа. Дараагийн мессежээс нь эхлэн хариулна.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (!enabled && !chats?.length && !done) return null;

  return (
    <section className="card">
      <div className="row">
        <h2 style={{ margin: 0 }}>Бот зогссон чатууд</h2>
        <div className="spacer" />
        <button className="ghost" onClick={load} disabled={busy !== ""}>
          Шинэчлэх
        </button>
      </div>
      <p className="muted small">Эдгээр хүн тантай холбогдохыг хүссэн. Ярьж дуусаад ботыг буцааж асаана уу.</p>
      {err && <p className="err small" role="alert">{err}</p>}
      {done && <p className="ok small" role="status">{done}</p>}
      {chats?.length === 0 && <p className="muted small">Одоогоор бот зогссон чат алга.</p>}
      {chats && chats.length > 0 && (
        <ul className="handoffs">
          {chats.map((c) => (
            <li key={c.senderId}>
              <div>
                <strong>{c.name ?? `Messenger хэрэглэгч (…${c.senderId.slice(-4)})`}</strong>
                {c.snippet && <span className="small">{c.snippet}</span>}
                <span className="muted small">{dateTime(c.until)} хүртэл зогссон</span>
              </div>
              {c.url && (
                <a className="btn-sm" href={c.url} target="_blank" rel="noreferrer">
                  Чат нээх
                </a>
              )}
              <button className="primary" onClick={() => resume(c)} disabled={busy !== ""}>
                {busy === c.senderId ? "Асааж байна…" : "Ботыг асаах"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
