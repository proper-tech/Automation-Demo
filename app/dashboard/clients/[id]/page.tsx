"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Client, Viewing } from "@/lib/crm";
import type { Listing } from "@/lib/listings";
import { NEED_LABEL, shownStage, STAGE_LABEL, STAGES, VIEWING_LABEL } from "@/lib/crmLabels";
import { dateTime, inDays, moneyShort } from "@/lib/format";
import { formatPrice, PROPERTY_LABEL } from "@/lib/postText";
import { Icon } from "../../Icon";
import { Loading } from "../../Loading";
import ClientForm from "../ClientForm";
import { LIMITS } from "@/lib/limits";

type Data = { client: Client; matches: Listing[]; viewings: Viewing[]; titles: Record<string, string> };

export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/clients/${id}`, { cache: "no-store" });
    const data = await r.json();
    if (!r.ok) setErr(data.error);
    else setD(data);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function patch(body: Record<string, unknown>) {
    const r = await fetch(`/api/clients/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (r.ok) await load();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    await patch({ note });
    setNote("");
  }

  async function remove() {
    if (!d || !window.confirm(`${d.client.name}-г устгах уу?`)) return;
    await fetch(`/api/clients/${id}`, { method: "DELETE" });
    router.push("/dashboard/clients");
  }

  async function sendLink(l: Listing) {
    const url = `${window.location.origin}/p/${l.id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Энэ холбоосыг хуулна уу:", url);
    }
    await patch({ note: `Санал болгосон: ${l.title} (${url})`, ...(d?.client.stage === "new" ? { stage: "contacted" } : {}) });
    setToast("Холбоос хуулагдлаа. Үйлчлүүлэгч рүүгээ Messenger, Viber-ээр илгээгээрэй.");
    setTimeout(() => setToast(""), 3000);
  }

  if (err) return <div className="page"><p className="note err-note">{err}</p><Link href="/dashboard/clients">← Үйлчлүүлэгчид</Link></div>;
  if (!d) return <Loading rows={3} />;
  const c = d.client;
  const stage = shownStage(c.stage);
  const late = c.nextFollowUp && new Date(c.nextFollowUp).getTime() < Date.now();

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Link href="/dashboard/clients" className="muted small">← Үйлчлүүлэгчид</Link>
          <h1>{c.name}</h1>
          <p className="muted">
            {NEED_LABEL[c.need]}
            {c.propertyType && ` · ${PROPERTY_LABEL[c.propertyType]}`}
            {c.district && ` · ${c.district}`}
            {c.rooms != null && ` · ${c.rooms} өрөө`}
            {c.budget != null && ` · ${moneyShort(c.budget)}`}
            {c.source && ` · ${c.source}`}
          </p>
        </div>
        <div className="head-actions">
          {c.phone && <a className="btn primary" href={`tel:${c.phone}`}><Icon name="phone" /> {c.phone}</a>}
          <button className="btn ghost" onClick={() => setEditing(true)}><Icon name="edit" /> Засах</button>
        </div>
      </header>

      <section className="card">
        <h2 id="stage-q">Энэ үйлчлүүлэгч ямар байна вэ?</h2>
        <div className="stagebar" role="group" aria-labelledby="stage-q">
          {STAGES.map((s) => (
            <button key={s} className={`stage-step st-${s}${stage === s ? " on" : ""}`} aria-pressed={stage === s} onClick={() => stage !== s && patch({ stage: s })}>
              {stage === s && <Icon name="check" size={16} />} {STAGE_LABEL[s]}
            </button>
          ))}
        </div>
        {/* A finished client needs no call. */}
        {stage !== "won" && stage !== "lost" && (
          <div className="followup">
            <h2>Хэзээ эргэж залгах вэ?</h2>
            {c.nextFollowUp ? (
              <p>
                <Icon name="clock" /> <strong className={late ? "late" : ""}>{dateTime(c.nextFollowUp)}{late && " (хоцорсон)"}</strong>
                <button className="link" onClick={() => patch({ nextFollowUp: "" })}>Болих</button>
              </p>
            ) : (
              <p className="muted">Өдрөө сонгоход тэр өдөр нүүр хуудсанд сануулна.</p>
            )}
            <div className="chips">
              {[["Маргааш", 1], ["3 хоногийн дараа", 3], ["7 хоногийн дараа", 7]].map(([label, n]) => (
                <button key={label} className="chip-btn" onClick={() => patch({ nextFollowUp: inDays(n as number) })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {toast && <p className="toast">{toast}</p>}

      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h2>Тохирох байрууд</h2>
            <span className="muted small">Таны зарнаас автоматаар</span>
          </div>
          {d.matches.length === 0 ? (
            <p className="empty-line">
              {c.need === "sell" || c.need === "let"
                ? "Энэ үйлчлүүлэгч өөрийн байраа зарах/түрээслүүлэх гэж байна. Түүний байрыг шинэ зар болгон оруулаарай."
                : "Одоогоор шалгуурт тохирох идэвхтэй зар алга."}
              {(c.need === "sell" || c.need === "let") && (
                <> <Link href="/dashboard/listings/new">Зар оруулах</Link></>
              )}
            </p>
          ) : (
            <ul className="match-list">
              {d.matches.map((l) => (
                <li key={l.id}>
                  {l.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/uploads/${l.images[0]}`} alt="" />
                  ) : (
                    <span className="noimg-sm"><Icon name="building" /></span>
                  )}
                  <div className="match-body">
                    <Link href={`/dashboard/listings/${l.id}`}><strong>{l.title}</strong></Link>
                    <span className="muted small">
                      {formatPrice(l.price, l.currency)} {l.district && `· ${l.district}`} {l.rooms != null && `· ${l.rooms} өрөө`}
                    </span>
                  </div>
                  <div className="match-actions">
                    <button className="btn-sm" onClick={() => sendLink(l)}><Icon name="link" size={14} /> Холбоос</button>
                    <Link className="btn-sm" href={`/dashboard/viewings?new=1&client=${c.id}&listing=${l.id}`}><Icon name="calendar" size={14} /> Үзлэг</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="card-head spaced">
            <h2>Үзлэгүүд</h2>
            <Link href={`/dashboard/viewings?new=1&client=${c.id}`} className="muted small">+ Үзлэг товлох</Link>
          </div>
          {d.viewings.length === 0 ? (
            <p className="empty-line">Үзлэг хийгээгүй.</p>
          ) : (
            <ul className="agenda">
              {d.viewings.map((v) => (
                <li key={v.id}>
                  <div className="agenda-body">
                    <span className="agenda-date">{dateTime(v.at)}</span>
                    <strong>{d.titles[v.listingId] ?? "Устгасан зар"}</strong>
                    {v.feedback && <span className="muted">“{v.feedback}”</span>}
                  </div>
                  <span className={`badge vs-${v.status}`}>{VIEWING_LABEL[v.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Тэмдэглэл</h2>
          </div>
          <form onSubmit={addNote} className="note-form">
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.clientNote} placeholder="Ярьсан зүйлээ тэмдэглэх: юу хэлсэн, юуг сонирхсон…" />
            <button className="btn primary" disabled={!note.trim()}>Нэмэх</button>
          </form>
          {c.notes.length === 0 ? (
            <p className="empty-line">Тэмдэглэл алга.</p>
          ) : (
            <ul className="timeline">
              {[...c.notes].reverse().map((n, i) => (
                <li key={i}>
                  <span className="muted small">{dateTime(n.at)}</span>
                  <p>{n.text}</p>
                </li>
              ))}
            </ul>
          )}
          <button className="link danger-text small" onClick={remove}>Үйлчлүүлэгчийг устгах</button>
        </section>
      </div>

      {editing && (
        <div className="modal-back" onClick={() => setEditing(false)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2>Мэдээлэл засах</h2>
            <ClientForm
              client={c}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                load();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
