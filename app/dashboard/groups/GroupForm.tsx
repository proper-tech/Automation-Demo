"use client";

import { useState } from "react";
import { LIMITS } from "@/lib/limits";
import type { Group } from "@/lib/sharing";
import { Icon } from "../Icon";

// Save one Facebook group: its link, and a short name the agent will recognise.
export default function GroupForm({ onAdded, compact }: { onAdded: (g: Group) => void; compact?: boolean }) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
      setUrl("");
      setName("");
      onAdded(data.group);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={compact ? "group-form compact" : "group-form"} onSubmit={submit}>
      <label className="field">
        <span>Группийн холбоос</span>
        <input type="url" inputMode="url" placeholder="facebook.com/groups/..." value={url} onChange={(e) => setUrl(e.target.value)} maxLength={LIMITS.link} required />
      </label>
      <label className="field">
        <span>Нэр (өөртөө ойлгомжтой)</span>
        <input type="text" placeholder="Жишээ нь: Байр зарна, түрээслэнэ" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.groupName} />
      </label>
      <button className="btn primary" disabled={busy || !url.trim()}>
        <Icon name="plus" /> {busy ? "Хадгалж байна…" : "Групп нэмэх"}
      </button>
      {err && <p className="field-err">{err}</p>}
    </form>
  );
}
