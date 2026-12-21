"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Client, Viewing } from "@/lib/crm";
import type { Listing } from "@/lib/listings";
import { VIEWING_LABEL } from "@/lib/crmLabels";
import { dayLabel, fromLocalInput, inDays, timeOf, toLocalInput } from "@/lib/format";
import { Icon } from "../Icon";
import { LIMITS } from "@/lib/limits";

export default function ViewingsPage() {
  const [viewings, setViewings] = useState<Viewing[] | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [adding, setAdding] = useState<{ client?: string; listing?: string } | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [feedbackFor, setFeedbackFor] = useState<Viewing | null>(null);

  const load = useCallback(async () => {
    const [v, l, c] = await Promise.all([
      fetch("/api/viewings", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/listings", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/clients", { cache: "no-store" }).then((r) => r.json()),
    ]);
    setViewings(v.viewings ?? []);
    setListings(l.listings ?? []);
    setClients(c.clients ?? []);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("new")) setAdding({ client: p.get("client") ?? undefined, listing: p.get("listing") ?? undefined });
    load();
  }, [load]);

  async function patch(id: string, body: Record<string, unknown>) {
    await fetch(`/api/viewings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    load();
  }

  if (!viewings) return <div className="page"><p className="muted">Ачаалж байна…</p></div>;

  const title = (id: string) => listings.find((l) => l.id === id)?.title ?? "Устгасан зар";
  const client = (id: string) => clients.find((c) => c.id === id);
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const upcoming = viewings.filter((v) => v.status === "scheduled" && new Date(v.at) >= startToday);
  const past = viewings.filter((v) => !upcoming.includes(v)).reverse();

  // Group upcoming by day
  const groups: { day: string; items: Viewing[] }[] = [];
  for (const v of upcoming) {
    const day = dayLabel(v.at);
    const g = groups.find((x) => x.day === day);
    if (g) g.items.push(v);
    else groups.push({ day, items: [v] });
  }

  const row = (v: Viewing, withDay = false) => {
    const c = client(v.clientId);
    return (
      <li key={v.id} className={`vrow vs-${v.status}`}>
        <span className={withDay ? "vtime wide" : "vtime"}>{withDay ? `${dayLabel(v.at)} ${timeOf(v.at)}` : timeOf(v.at)}</span>
        <div className="vbody">
          <Link href={`/dashboard/listings/${v.listingId}`}><strong>{title(v.listingId)}</strong></Link>
          <span className="muted small">
            {c ? <Link href={`/dashboard/clients/${c.id}`}>{c.name}</Link> : "Үйлчлүүлэгч сонгоогүй"}
            {c?.phone && <> · <a href={`tel:${c.phone}`}>{c.phone}</a></>}
            {v.note && <> · {v.note}</>}
          </span>
          {v.feedback && <span className="feedback">“{v.feedback}”</span>}
        </div>
        {v.status === "scheduled" ? (
          <div className="vactions">
            <button className="btn-sm" onClick={() => setFeedbackFor(v)}><Icon name="check" size={14} /> Болсон</button>
            <button className="btn-sm muted" onClick={() => patch(v.id, { status: "cancelled" })}>Цуцлах</button>
          </div>
        ) : (
          <span className={`badge vs-${v.status}`}>{VIEWING_LABEL[v.status]}</span>
        )}
      </li>
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Үзлэгүүд</h1>
          <p className="muted">Байр үзүүлэх цагаа товлож, үйлчлүүлэгчийн сэтгэгдлийг тэмдэглэнэ.</p>
        </div>
        <button className="btn primary" onClick={() => setAdding({})}>
          <Icon name="plus" /> Үзлэг товлох
        </button>
      </header>

      {groups.length === 0 ? (
        <div className="card empty">
          <span className="empty-icon"><Icon name="calendar" size={28} /></span>
          <h2>Товлосон үзлэг алга</h2>
          <p className="muted">Үйлчлүүлэгчтэй тохирсон үзлэгээ энд товлоход нүүр хуудсанд тань сануулна.</p>
          <button className="btn primary" onClick={() => setAdding({})}><Icon name="plus" /> Үзлэг товлох</button>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.day} className="card">
            <div className="card-head"><h2>{g.day}</h2><span className="muted small">{g.items.length} үзлэг</span></div>
            <ul className="vlist">{g.items.map((v) => row(v))}</ul>
          </section>
        ))
      )}

      {past.length > 0 && (
        <section className="card">
          <button className="link" onClick={() => setShowPast((x) => !x)}>
            {showPast ? "▲" : "▼"} Өмнөх үзлэгүүд ({past.length})
          </button>
          {showPast && <ul className="vlist">{past.map((v) => row(v, true))}</ul>}
        </section>
      )}

      {adding && (
        <NewViewing
          listings={listings.filter((l) => l.status !== "sold")}
          clients={clients.filter((c) => c.stage !== "lost")}
          preset={adding}
          onClose={() => setAdding(null)}
          onSaved={() => {
            setAdding(null);
            load();
          }}
        />
      )}

      {feedbackFor && (
        <div className="modal-back" onClick={() => setFeedbackFor(null)}>
          <FeedbackDialog
            onCancel={() => setFeedbackFor(null)}
            onSave={async (feedback) => {
              await patch(feedbackFor.id, { status: "done", feedback });
              setFeedbackFor(null);
            }}
          />
        </div>
      )}
    </div>
  );
}

function FeedbackDialog({ onCancel, onSave }: { onCancel: () => void; onSave: (f: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const quick = ["Их таалагдсан", "Үнийг бодож үзнэ", "Таалагдаагүй", "Дахин үзэхийг хүссэн"];
  return (
    <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
      <h2>Үзлэг ямар болсон бэ?</h2>
      <div className="chips">
        {quick.map((q) => (
          <button key={q} className={text === q ? "chip-btn on" : "chip-btn"} onClick={() => setText(q)}>{q}</button>
        ))}
      </div>
      <label className="field">
        <span>Үйлчлүүлэгчийн сэтгэгдэл (заавал биш)</span>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.feedback} />
      </label>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onCancel}>Болих</button>
        <button className="btn primary" onClick={() => onSave(text)}>Хадгалах</button>
      </div>
    </div>
  );
}

function NewViewing({
  listings,
  clients,
  preset,
  onClose,
  onSaved,
}: {
  listings: Listing[];
  clients: Client[];
  preset: { client?: string; listing?: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [listingId, setListingId] = useState(preset.listing ?? "");
  const [clientId, setClientId] = useState(preset.client ?? "");
  const [at, setAt] = useState(toLocalInput(inDays(1, 11)));
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/viewings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId, clientId, at: fromLocalInput(at), note }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      setBusy(false);
    } else onSaved();
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save} role="dialog" aria-modal="true">
        <h2>Үзлэг товлох</h2>
        {listings.length === 0 ? (
          <p className="note">Эхлээд <Link href="/dashboard/listings/new">зар оруулна уу</Link>.</p>
        ) : (
          <>
            <label className="field">
              <span>Аль байр?</span>
              <select value={listingId} onChange={(e) => setListingId(e.target.value)} required>
                <option value="">Сонгох…</option>
                {listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Хэнд үзүүлэх?</span>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">— Сонгоогүй —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${c.phone})` : ""}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Хэзээ?</span>
              <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} required />
            </label>
            <label className="field">
              <span>Тэмдэглэл</span>
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.viewingNote} placeholder="Жишээ: Түлхүүрийг манаачаас авах" />
            </label>
          </>
        )}
        {err && <p className="note err-note">{err}</p>}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Болих</button>
          <button className="btn primary" disabled={busy || listings.length === 0}>Товлох</button>
        </div>
      </form>
    </div>
  );
}
