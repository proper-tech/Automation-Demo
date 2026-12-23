"use client";

import { useEffect, useState } from "react";
import { LIMITS } from "@/lib/limits";
import { dateTime } from "@/lib/format";
import { Icon } from "../Icon";
import { Loading } from "../Loading";

type AgentRow = { id: string; name: string; email: string; phone: string };
type Data = { agents: AgentRow[]; invites: { email: string; expiresAt: string }[] };
type Made = { kind: "invite" | "reset"; email: string; url: string; expiresAt: string };

// Admins only (ADMIN_EMAILS). Makes the one-time links that let a paid agent in, or back in.
export default function AgentsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [email, setEmail] = useState("");
  const [made, setMade] = useState<Made | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await fetch("/api/agents", { cache: "no-store" });
    const d = await r.json();
    if (r.ok) setData(d);
    else setErr(d.error);
  }
  useEffect(() => { load().catch(() => setErr("Ачаалж чадсангүй. Хуудсаа дахин нээнэ үү.")); }, []);

  async function make(body: { kind: "invite"; email: string } | { kind: "reset"; agentId: string }) {
    setBusy(true);
    setErr("");
    setMade(null);
    setCopied(false);
    try {
      const r = await fetch("/api/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      const path = body.kind === "invite" ? `/signup?invite=${d.token}` : `/reset?code=${d.token}`;
      setMade({ kind: body.kind, email: d.email, url: window.location.origin + path, expiresAt: d.expiresAt });
      if (body.kind === "invite") setEmail("");
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  if (!data) return err ? <div className="page narrow"><p className="note err-note">{err}</p></div> : <Loading rows={2} narrow />;

  return (
    <div className="page narrow">
      <header className="page-head"><h1>Агентууд</h1></header>
      {err && <p className="note err-note" role="alert">{err}</p>}

      {made && (
        <section className="card saved-card" role="status">
          <h2><Icon name="check" size={22} /> {made.kind === "invite" ? "Урилга бэлэн" : "Нууц үг сэргээх холбоос бэлэн"}</h2>
          <p>Доорх холбоосыг <strong>{made.email}</strong> хаягтай агентад Messenger эсвэл Viber-аар илгээнэ үү. Нэг удаа ашиглана, {dateTime(made.expiresAt)} хүртэл хүчинтэй.</p>
          <input type="text" readOnly value={made.url} onFocus={(e) => e.target.select()} aria-label="Холбоос" />
          <div className="saved-actions made-actions">
            <button
              className="btn primary"
              onClick={() => navigator.clipboard.writeText(made.url).then(() => setCopied(true), () => setErr("Хуулж чадсангүй. Холбоосыг гараар сонгож хуулна уу."))}
            >
              <Icon name={copied ? "check" : "copy"} /> {copied ? "Хуулсан" : "Холбоос хуулах"}
            </button>
          </div>
        </section>
      )}

      <form className="card" onSubmit={(e) => { e.preventDefault(); make({ kind: "invite", email }); }}>
        <h2>Шинэ агент урих</h2>
        <label className="field">
          <span>Төлбөрөө төлсөн агентын имэйл</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={LIMITS.email} autoComplete="off" required />
        </label>
        <button className="btn primary" disabled={busy}><Icon name="plus" /> Урилга үүсгэх</button>
        {data.invites.length > 0 && (
          <>
            <h3 className="invites-head">Бүртгүүлэхийг хүлээж байгаа</h3>
            <ul className="agent-rows">
              {data.invites.map((i) => (
                <li key={i.email}><div><strong>{i.email}</strong><span className="muted">{dateTime(i.expiresAt)} хүртэл хүчинтэй</span></div></li>
              ))}
            </ul>
          </>
        )}
      </form>

      <section className="card">
        <h2>Бүртгэлтэй агентууд</h2>
        <p className="muted">Нууц үгээ мартсан хүнд холбоос илгээхийн өмнө бүртгэлтэй утас руу нь залгаж, өөрөө мөн эсэхийг шалгаарай.</p>
        <ul className="agent-rows">
          {data.agents.map((a) => (
            <li key={a.id}>
              <div><strong>{a.name}</strong><span className="muted">{a.email}{a.phone && `, ${a.phone}`}</span></div>
              <button className="btn-sm" disabled={busy} onClick={() => make({ kind: "reset", agentId: a.id })}><Icon name="key" size={16} /> Нууц үг сэргээх</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
