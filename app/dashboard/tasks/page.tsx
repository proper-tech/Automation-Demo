"use client";

import { useState } from "react";
import type { Task } from "@/lib/tasks";
import { dayLabel, toLocalInput } from "@/lib/format";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";

// A calendar day in this browser's time zone, n days from today.
const dayKey = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toLocalInput(d.toISOString()).slice(0, 10);
};
// Midday, so the day never shifts when it is turned into a time.
const label = (day: string) => dayLabel(`${day}T12:00:00`);

export default function TasksPage() {
  const { data, err, reload } = useLoad<{ tasks: Task[] }>("/api/tasks");
  const [text, setText] = useState("");
  const [due, setDue] = useState(dayKey(0));
  const [other, setOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const [showDone, setShowDone] = useState(false);

  async function send(path: string, method: string, body?: unknown) {
    setSaveErr("");
    const r = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    if (r?.ok) {
      await reload();
      return true;
    }
    const d = await r?.json().catch(() => null);
    setSaveErr(d?.error ?? "Хадгалж чадсангүй. Интернэтээ шалгаад дахин дарна уу.");
    return false;
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (await send("/api/tasks", "POST", { text, due })) setText("");
    setBusy(false);
  }

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} narrow />;

  const today = dayKey(0);
  const open = data.tasks.filter((t) => !t.doneAt);
  const done = data.tasks.filter((t) => t.doneAt);
  const groups = [
    { name: "Хугацаа хэтэрсэн", late: true, items: open.filter((t) => t.due && t.due < today) },
    { name: "Өнөөдөр", late: false, items: open.filter((t) => t.due === today) },
    { name: "Дараа", late: false, items: open.filter((t) => t.due && t.due > today) },
    { name: "Хугацаагүй", late: false, items: open.filter((t) => !t.due) },
  ].filter((g) => g.items.length > 0);

  const pickDay = (name: string, value: string) => (
    <button type="button" className={!other && due === value ? "on" : ""} aria-pressed={!other && due === value} onClick={() => { setOther(false); setDue(value); }}>
      {name}
    </button>
  );

  const row = (t: Task) => (
    <li key={t.id} className={t.doneAt ? "task done" : "task"}>
      <button className="task-check" role="checkbox" aria-checked={Boolean(t.doneAt)} aria-label={t.text} onClick={() => send(`/api/tasks/${t.id}`, "PATCH", { done: !t.doneAt })}>
        <span>{t.doneAt && <Icon name="check" size={18} />}</span>
      </button>
      <div>
        <strong>{t.text}</strong>
        {t.due && !t.doneAt && t.due !== today && <span className={t.due < today ? "late small" : "muted small"}>{label(t.due)}</span>}
      </div>
      <button className="iconbtn" aria-label={`Устгах: ${t.text}`} title="Устгах" onClick={() => send(`/api/tasks/${t.id}`, "DELETE")}><Icon name="trash" /></button>
    </li>
  );

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>Хийх ажлууд</h1>
          <p className="muted">Мартахгүй байх ажлаа бичээрэй. Өнөөдрийнх нь нүүр хуудсанд тань бас харагдана.</p>
        </div>
      </header>

      <form className="card" onSubmit={add}>
        <label className="field">
          <span>Юу хийх вэ?</span>
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.task} placeholder="Жишээ: Гэрээний хуулбар бэлдэх" />
        </label>
        <div className="field">
          <span>Хэзээ?</span>
          <div className="seg">
            {pickDay("Өнөөдөр", dayKey(0))}
            {pickDay("Маргааш", dayKey(1))}
            {pickDay("Хугацаагүй", "")}
            <button type="button" className={other ? "on" : ""} aria-pressed={other} onClick={() => { setOther(true); setDue(dayKey(2)); }}>Өөр өдөр</button>
          </div>
          {other && <input type="date" aria-label="Өдөр" value={due} min={today} onChange={(e) => setDue(e.target.value)} required />}
        </div>
        {saveErr && <p className="note err-note" role="alert">{saveErr}</p>}
        <button className="btn primary" disabled={busy || !text.trim()}><Icon name="plus" /> Ажил нэмэх</button>
      </form>

      {groups.length === 0 && <p className="empty-line">Хийх ажил алга.</p>}
      {groups.map((g) => (
        <section key={g.name} className="card">
          <div className="card-head"><h2 className={g.late ? "late" : ""}>{g.name}</h2><span className="muted small">{g.items.length}</span></div>
          <ul className="task-list">{g.items.map(row)}</ul>
        </section>
      ))}

      {done.length > 0 && (
        <section className="card">
          <button className="link" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            {showDone ? "▲" : "▼"} Хийсэн ажлууд ({done.length})
          </button>
          {showDone && <ul className="task-list">{done.map(row)}</ul>}
        </section>
      )}
    </div>
  );
}
