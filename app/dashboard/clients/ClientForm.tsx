"use client";

import { useState } from "react";
import type { Client } from "@/lib/crm";
import { NEED_LABEL, shownStage, SOURCES, STAGE_LABEL, STAGES } from "@/lib/crmLabels";
import { fromLocalInput, inDays, moneyShort, toLocalInput } from "@/lib/format";
import { PROPERTY_LABEL } from "@/lib/postText";
import { LIMITS } from "@/lib/limits";
import { Select, toOptions } from "../../components/Select";

const DISTRICTS = ["Баянгол", "Баянзүрх", "Сонгинохайрхан", "Сүхбаатар", "Хан-Уул", "Чингэлтэй", "Налайх"];

type Props = { client?: Client; onSaved: (c: Client) => void; onCancel: () => void };

export default function ClientForm({ client, onSaved, onCancel }: Props) {
  const [f, setF] = useState({
    name: client?.name ?? "",
    phone: client?.phone ?? "",
    need: client?.need ?? "buy",
    propertyType: client?.propertyType ?? "",
    budget: client?.budget != null ? String(client.budget) : "",
    district: client?.district ?? "",
    rooms: client?.rooms != null ? String(client.rooms) : "",
    stage: shownStage(client?.stage ?? "new"),
    source: client?.source ?? "",
    nextFollowUp: toLocalInput(client ? client.nextFollowUp : inDays(1)),
    note: "",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  const budgetNum = Number(f.budget.replace(/[\s,]/g, ""));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(client ? `/api/clients/${client.id}` : "/api/clients", {
        method: client ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, nextFollowUp: fromLocalInput(f.nextFollowUp) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onSaved(data.client);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="form-grid">
      <label className="field">
        <span>Нэр *</span>
        <input type="text" value={f.name} onChange={set("name")} maxLength={LIMITS.clientName} autoFocus required />
      </label>
      <label className="field">
        <span>Утас</span>
        <input type="text" inputMode="tel" value={f.phone} onChange={set("phone")} maxLength={LIMITS.phone} />
      </label>
      <div className="field span-all">
        <span>Юу хайж байна вэ?</span>
        <div className="seg">
          {Object.entries(NEED_LABEL).map(([k, v]) => (
            <button type="button" key={k} className={f.need === k ? "on" : ""} onClick={() => setF((x) => ({ ...x, need: k as typeof x.need }))}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Төрөл</span>
        <Select
          value={f.propertyType}
          onChange={(propertyType) => setF((x) => ({ ...x, propertyType }))}
          options={[{ value: "", label: "Ямар ч" }, ...toOptions(PROPERTY_LABEL)]}
        />
      </label>
      <label className="field">
        <span>{f.need === "rent" ? "Сарын төсөв" : f.need === "sell" || f.need === "let" ? "Хүсч буй үнэ" : "Төсөв"}</span>
        <input type="text" inputMode="numeric" value={f.budget} onChange={set("budget")} maxLength={LIMITS.budget} placeholder="Жишээ: 300000000" />
        {f.budget && Number.isFinite(budgetNum) && <small className="muted">{moneyShort(budgetNum)}</small>}
      </label>
      <label className="field">
        <span>Дүүрэг</span>
        <input type="text" list="client-districts" value={f.district} onChange={set("district")} maxLength={LIMITS.district} />
        <datalist id="client-districts">
          {DISTRICTS.map((d) => <option key={d} value={d} />)}
        </datalist>
      </label>
      <label className="field">
        <span>Өрөө</span>
        <input type="text" inputMode="numeric" value={f.rooms} onChange={set("rooms")} maxLength={LIMITS.rooms} />
      </label>
      <label className="field">
        <span>Төлөв</span>
        <Select value={f.stage} onChange={(stage) => setF((x) => ({ ...x, stage }))} options={STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))} />
      </label>
      <label className="field">
        <span>Хаанаас ирсэн</span>
        <Select
          value={f.source}
          onChange={(source) => setF((x) => ({ ...x, source }))}
          options={[{ value: "", label: "Сонгоогүй" }, ...SOURCES.map((s) => ({ value: s, label: s }))]}
        />
      </label>
      <label className="field span-all">
        <span>Дараа нь хэзээ холбогдох вэ?</span>
        <div className="quickdates">
          <input type="datetime-local" value={f.nextFollowUp} onChange={set("nextFollowUp")} />
          {[["Маргааш", 1], ["3 хоногийн дараа", 3], ["7 хоногийн дараа", 7]].map(([label, d]) => (
            <button type="button" key={label} className="chip-btn" onClick={() => setF((x) => ({ ...x, nextFollowUp: toLocalInput(inDays(d as number)) }))}>
              {label}
            </button>
          ))}
        </div>
      </label>
      {!client && (
        <label className="field span-all">
          <span>Тэмдэглэл</span>
          <textarea rows={3} value={f.note} onChange={set("note")} maxLength={LIMITS.clientNote} placeholder="Жишээ: 2 хүүхэдтэй, сургуулийн ойр байр хайж байгаа" />
        </label>
      )}
      {err && <p className="note err-note span-all">{err}</p>}
      <div className="modal-actions span-all">
        <button type="button" className="btn ghost" onClick={onCancel}>Болих</button>
        <button className="btn primary" disabled={busy}>{busy ? "Хадгалж байна…" : "Хадгалах"}</button>
      </div>
    </form>
  );
}
