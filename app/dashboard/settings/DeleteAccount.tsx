"use client";

import Link from "next/link";
import { useState } from "react";

// Permanently deletes the agent's account and every listing, photo, client and viewing.
export default function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      return setErr(d.error || "Алдаа гарлаа");
    }
    try {
      localStorage.removeItem("fbpp.userToken");
    } catch {
      /* ignore */
    }
    window.location.href = "/";
  }

  return (
    <section className="card">
      <h2>Бүртгэл устгах</h2>
      <p className="muted">
        Таны бүртгэл, бүх зар ба зураг, үйлчлүүлэгч, үзлэг, AI хэрэглээний түүх бүрмөсөн устна. Буцаах боломжгүй.
        Facebook дээр аль хэдийн нийтэлсэн постууд Facebook дээр үлдэнэ. <Link href="/data-deletion">Дэлгэрэнгүй</Link>
      </p>
      {!open ? (
        <button className="danger" onClick={() => setOpen(true)}>Бүртгэлээ устгах…</button>
      ) : (
        <form onSubmit={remove} className="form-grid">
          <label className="field span-all">
            <span>Баталгаажуулахын тулд нууц үгээ оруулна уу</span>
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {err && <p className="note err-note span-all">{err}</p>}
          <div className="modal-actions span-all">
            <button type="button" className="btn ghost" onClick={() => { setOpen(false); setPassword(""); setErr(""); }} disabled={busy}>Болих</button>
            <button className="danger" disabled={busy || !password}>{busy ? "Устгаж байна…" : "Бүрмөсөн устгах"}</button>
          </div>
        </form>
      )}
    </section>
  );
}
