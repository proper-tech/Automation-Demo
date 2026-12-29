"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Client, ClientStage } from "@/lib/crm";
import { NEED_LABEL, shownStage, STAGE_LABEL, STAGES } from "@/lib/crmLabels";
import { dateTime, moneyShort } from "@/lib/format";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import ClientForm from "./ClientForm";
import { LIMITS } from "@/lib/limits";

export default function ClientsPage() {
  const router = useRouter();
  const [clients, setClients] = useState<Client[] | null>(null);
  const [stage, setStage] = useState<ClientStage | "open" | "all">("open");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new")) setAdding(true);
    fetch("/api/clients", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setClients(d.clients ?? []));
  }, []);

  if (!clients) return <Loading rows={3} />;

  const now = Date.now();
  const count = (s: ClientStage) => clients.filter((c) => shownStage(c.stage) === s).length;
  const needle = q.trim().toLowerCase();
  const shown = clients
    .filter((c) => (stage === "all" ? true : stage === "open" ? c.stage !== "won" && c.stage !== "lost" : shownStage(c.stage) === stage))
    .filter((c) => !needle || [c.name, c.phone, c.district].some((s) => s.toLowerCase().includes(needle)))
    .sort((a, b) => (a.nextFollowUp ?? "9999").localeCompare(b.nextFollowUp ?? "9999"));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Үйлчлүүлэгчид</h1>
          <p className="muted wide-only">Хэн юу хайж байгаа, хэзээ залгахаа нэг дороос харна.</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Icon name="plus" /> Үйлчлүүлэгч нэмэх
        </button>
      </header>

      <section className="pipeline">
        {STAGES.map((s) => (
          <button key={s} className={stage === s ? "pipe on" : "pipe"} onClick={() => setStage(stage === s ? "open" : s)}>
            <span className={`dot st-${s}`} />
            <span>{STAGE_LABEL[s]}</span>
            <strong>{count(s)}</strong>
          </button>
        ))}
      </section>

      <div className="toolbar">
        <div className="tabs">
          <button className={stage === "open" ? "tab on" : "tab"} onClick={() => setStage("open")}>Идэвхтэй</button>
          <button className={stage === "all" ? "tab on" : "tab"} onClick={() => setStage("all")}>Бүгд</button>
        </div>
        <div className="search">
          <Icon name="search" />
          <input type="text" placeholder="Нэр, утас, дүүргээр хайх" value={q} onChange={(e) => setQ(e.target.value)} maxLength={LIMITS.search} />
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="card empty">
          <span className="empty-icon"><Icon name="users" size={28} /></span>
          <h2>{clients.length === 0 ? "Үйлчлүүлэгч бүртгээгүй байна" : "Тохирох үйлчлүүлэгч алга"}</h2>
          {clients.length === 0 && (
            <>
              <p className="muted">Чатботоор асуулт асуусан хүн энд өөрөө нэмэгдэнэ. Залгасан хүнээ гараар бүртгээрэй. Хэзээ эргэж залгахыг сануулна.</p>
              <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" /> Эхний үйлчлүүлэгч</button>
            </>
          )}
        </div>
      ) : (
        <div className="card flush">
          <table className="table clients-table">
            <thead>
              <tr>
                <th>Нэр</th>
                <th>Хайж буй</th>
                <th>Төлөв</th>
                <th>Эргэж залгах</th>
                <th aria-label="Үйлдэл" />
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const due = c.nextFollowUp ? new Date(c.nextFollowUp).getTime() : null;
                const late = due !== null && due < now && c.stage !== "won" && c.stage !== "lost";
                return (
                  <tr key={c.id} onClick={() => router.push(`/dashboard/clients/${c.id}`)} className="clickable">
                    <td>
                      <strong>{c.name}</strong>
                      {c.phone && <span className="muted small block">{c.phone}</span>}
                    </td>
                    <td>
                      {NEED_LABEL[c.need]}
                      <span className="muted small block">
                        {[c.district, c.rooms != null && `${c.rooms} өрөө`, c.budget != null && moneyShort(c.budget)].filter(Boolean).join(", ")}
                      </span>
                    </td>
                    <td><span className={`badge st-${shownStage(c.stage)}`}>{STAGE_LABEL[c.stage]}</span></td>
                    <td className={late ? "call-at late" : c.nextFollowUp ? "call-at" : "call-at none"}>{c.nextFollowUp ? <><span className="call-label">Эргэж залгах: </span>{late && <Icon name="alert" size={14} />} {dateTime(c.nextFollowUp)}</> : <span className="muted">—</span>}</td>
                    <td className="right" onClick={(e) => e.stopPropagation()}>
                      {c.phone && (
                        <a className="btn-sm" href={`tel:${c.phone}`}><Icon name="phone" size={14} /> Залгах</a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {adding && (
        <div className="modal-back" onClick={() => setAdding(false)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2>Шинэ үйлчлүүлэгч</h2>
            <ClientForm
              onCancel={() => setAdding(false)}
              onSaved={(c) => router.push(`/dashboard/clients/${c.id}`)}
            />
          </div>
        </div>
      )}
      <p className="muted small hint-line">
        Санамж: үйлчлүүлэгч дээр дарвал түүнд <Link href="/dashboard/listings">тохирох байрууд</Link> автоматаар гарч ирнэ.
      </p>
    </div>
  );
}
