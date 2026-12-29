"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { MatchedClient } from "@/app/api/listings/[id]/clients/route";
import { Icon } from "../../../Icon";
import { Loading } from "../../../Loading";
import { useLoad } from "../../../useLoad";

type Data = { title: string; open: boolean; clients: MatchedClient[] };

export default function ListingClients() {
  const { id } = useParams<{ id: string }>();
  const { data, err } = useLoad<Data>(`/api/listings/${id}/clients`);
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/usage").then((r) => r.json()).then((u) => setPrice(u.prices?.message ?? null)).catch(() => undefined);
  }, []);

  return (
    <div className="page narrow">
      <Link href="/dashboard/listings" className="muted small">← Миний зарууд</Link>
      <header className="page-head">
        <div>
          <h1>Тохирох үйлчлүүлэгчид</h1>
          {data && <p className="muted">{data.title}</p>}
        </div>
      </header>
      {err && <p className="note err-note" role="alert">{err}</p>}
      {!data && !err && <Loading rows={2} bare />}
      {data && !data.open && (
        <section className="card"><p>Энэ зар нийтлэгдээгүй эсвэл зарагдсан байна. Нийтэлсэн зард л тохирох үйлчлүүлэгчийг харуулна.</p></section>
      )}
      {data?.open && data.clients.length === 0 && (
        <section className="card">
          <p>Одоогоор энэ байртай тохирох үйлчлүүлэгч алга.</p>
          <p className="muted">Үйлчлүүлэгчийн төсөв, дүүрэг, өрөөг бүртгэсэн байвал энд өөрөө гарч ирнэ. <Link href="/dashboard/clients">Үйлчлүүлэгчид</Link></p>
        </section>
      )}
      {data?.open && data.clients.length > 0 && (
        <>
          <p className="muted">Мессежийг уншаад, хүсвэл засаад илгээнэ үү. Систем өөрөө хэнд ч илгээхгүй.</p>
          {data.clients.map((c) => <ClientCard key={c.id} listingId={id} title={data.title} c={c} price={price} />)}
        </>
      )}
    </div>
  );
}

function ClientCard({ listingId, title, c, price }: { listingId: string; title: string; c: MatchedClient; price: number | null }) {
  const [message, setMessage] = useState(c.message);
  const [offered, setOffered] = useState(c.offered);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function rewrite() {
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch("/api/ai/message", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId, clientId: c.id }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setMessage(d.message);
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  // Kept in the client's notes, so the same home is not offered twice.
  async function remember() {
    const r = await fetch(`/api/clients/${c.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: `Санал болгосон: ${title} (${window.location.origin}/p/${listingId})`, ...(c.stage === "new" && { stage: "contacted" }) }),
    }).catch(() => null);
    if (r?.ok) setOffered(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      return setNote({ ok: false, text: "Хуулж чадсангүй. Мессежийг сонгоод өөрөө хуулна уу." });
    }
    setNote({ ok: true, text: "Хууллаа. Messenger эсвэл Viber-т буулгаад илгээгээрэй." });
    await remember();
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2><Link href={`/dashboard/clients/${c.id}`}>{c.name}</Link></h2>
        {offered && <span className="status s-sold">Санал болгосон</span>}
      </div>
      <p>Хайж байгаа: <strong>{c.need}</strong></p>
      {c.notes.length > 0 && <p className="warn-line"><Icon name="alert" size={16} /> {c.notes.join(", ")}</p>}
      <textarea rows={9} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} aria-label={`${c.name} руу илгээх мессеж`} />
      <div className="row match-send">
        <button className="btn primary" onClick={copy} disabled={busy}><Icon name="copy" /> Мессежийг хуулах</button>
        {c.phone && <a className="btn ghost touch-only" href={`sms:${c.phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(message)}`} onClick={() => remember()}>SMS бичих</a>}
        {c.phone && <a className="btn ghost" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" /> Залгах</a>}
        <button className="btn ghost" onClick={rewrite} disabled={busy}><Icon name="spark" /> {busy ? "AI бичиж байна…" : `AI-аар найруулах${price ? ` (${price} кредит)` : ""}`}</button>
      </div>
      {note && <p className={note.ok ? "ok" : "err"} role="status">{note.text}</p>}
    </section>
  );
}
