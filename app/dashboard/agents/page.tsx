"use client";

import { useEffect, useState } from "react";
import { LIMITS } from "@/lib/limits";
import { dateTime } from "@/lib/format";
import { Select, toOptions } from "../../components/Select";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { Face } from "../ui";

type Role = "admin" | "broker" | "agent";
const ROLE_LABEL: Record<Role, string> = { agent: "Агент", broker: "Брокер", admin: "Админ" };
type AgentRow = { id: string; name: string; email: string; phone: string; role: Role; branchId: string | null; locked: "self" | "fixed" | null; listings: number };
type Branch = { id: string; name: string; agents: number };
type Data = { agents: AgentRow[]; branches: Branch[]; invites: { email: string; expiresAt: string }[] };
type Made = { kind: "invite" | "reset"; email: string; url: string; expiresAt: string };

// Admins only. Sets up branches, changes roles, and makes the one-time links that let a paid agent in, or back in.
export default function AgentsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [email, setEmail] = useState("");
  const [branchName, setBranchName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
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

  // One change on the server, then the lists again.
  async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    setErr("");
    let ok = false;
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      ok = true;
      await load();
    } catch (e) {
      setErr((e as Error).message);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setBusy(false);
    return ok;
  }

  function changeRole(a: AgentRow, role: Role) {
    const question = role === "admin"
      ? `${a.name}-г админ болгох уу? Агент урих, эрх өөрчлөх, нууц үг сэргээх боломжтой болно.`
      : role === "broker"
        ? `${a.name}-г брокер болгох уу? Салбарынхаа бүх агентын үр дүн, зарыг харна.`
        : `${a.name}-г агент болгох уу? Зөвхөн өөрийн зар, үйлчлүүлэгчээ харна.`;
    if (window.confirm(question)) send(`/api/agents/${a.id}`, "PATCH", { role });
  }

  async function addBranch(e: React.FormEvent) {
    e.preventDefault();
    if (await send("/api/branches", "POST", { name: branchName })) setBranchName("");
  }

  async function saveBranchName(e: React.FormEvent) {
    e.preventDefault();
    if (editing && (await send(`/api/branches/${editing.id}`, "PATCH", { name: editing.name }))) setEditing(null);
  }

  if (!data) return err ? <div className="page narrow"><p className="note err-note">{err}</p></div> : <Loading rows={2} narrow />;

  return (
    <div className="page admin-cols">
      <header className="page-head">
        <div>
          <h1>Агентууд</h1>
          <p className="muted">
            {data.agents.length} бүртгэл, {data.agents.filter((a) => a.role === "admin").length} админ, {data.agents.reduce((n, a) => n + a.listings, 0)} идэвхтэй зар
          </p>
        </div>
      </header>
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

      <div className="admin-side">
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
        <h2>Салбарууд</h2>
        <form className="branch-form" onSubmit={addBranch}>
          <label className="field">
            <span>Шинэ салбарын нэр</span>
            <input type="text" value={branchName} onChange={(e) => setBranchName(e.target.value)} maxLength={LIMITS.branchName} required />
          </label>
          <button className="btn ghost" disabled={busy}><Icon name="plus" /> Салбар нэмэх</button>
        </form>
        {data.branches.length > 0 && (
          <ul className="agent-rows invites-head">
            {data.branches.map((b) => (
              <li key={b.id}>
                {editing?.id === b.id ? (
                  <form className="branch-form" onSubmit={saveBranchName}>
                    <label className="field">
                      <span>Салбарын нэр</span>
                      <input type="text" value={editing.name} onChange={(e) => setEditing({ id: b.id, name: e.target.value })} maxLength={LIMITS.branchName} autoFocus required />
                    </label>
                    <button className="btn primary" disabled={busy}>Хадгалах</button>
                    <button type="button" className="btn ghost" onClick={() => setEditing(null)}>Болих</button>
                  </form>
                ) : (
                  <>
                    <div><strong>{b.name}</strong><span className="muted">{b.agents} агент</span></div>
                    <div className="agent-actions">
                      <button className="btn-sm" disabled={busy} onClick={() => setEditing({ id: b.id, name: b.name })}><Icon name="edit" size={16} /> Нэр засах</button>
                      {b.agents === 0 && (
                        <button className="btn-sm" disabled={busy} onClick={() => window.confirm(`«${b.name}» салбарыг устгах уу?`) && send(`/api/branches/${b.id}`, "DELETE")}><Icon name="trash" size={16} /> Устгах</button>
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      </div>

      <section className="card admin-main">
        <h2>Бүртгэлтэй агентууд</h2>
        <p className="muted">Нууц үгээ мартсан хүнд холбоос илгээхийн өмнө бүртгэлтэй утас руу нь залгаж, өөрөө мөн эсэхийг шалгаарай.</p>
        <ul className="agent-rows">
          {data.agents.map((a) => (
            <li key={a.id}>
              <Face name={a.name} id={a.id} size={48} />
              <div>
                <strong>
                  {a.name}{a.locked === "self" && " (та)"} <span className={a.role === "agent" ? "badge" : "badge st-won"}>{ROLE_LABEL[a.role]}</span>
                </strong>
                <span className="muted">{a.email}{a.phone && `, ${a.phone}`}</span>
                <span className="muted small">
                  {a.listings} идэвхтэй зар{a.locked === "fixed" && ". Админ эрх серверийн тохиргоонд бичигдсэн."}
                </span>
              </div>
              <div className="agent-access">
                {data.branches.length > 0 && (
                  <Select
                    aria-label={`${a.name}: салбар`} value={a.branchId ?? ""} disabled={busy}
                    options={[{ value: "", label: "Салбаргүй" }, ...data.branches.map((b) => ({ value: b.id, label: b.name }))]}
                    onChange={(branchId) => send(`/api/agents/${a.id}`, "PATCH", { branchId: branchId || null })}
                  />
                )}
                {!a.locked && (
                  <Select aria-label={`${a.name}: эрх`} value={a.role} disabled={busy} options={toOptions(ROLE_LABEL)} onChange={(role) => changeRole(a, role)} />
                )}
                <button className="btn-sm" disabled={busy} onClick={() => make({ kind: "reset", agentId: a.id })}><Icon name="key" size={16} /> Нууц үг сэргээх</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
