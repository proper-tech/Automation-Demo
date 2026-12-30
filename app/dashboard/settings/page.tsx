"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAgent } from "../AgentContext";
import { LIMITS } from "@/lib/limits";
import { SampleButton } from "../Samples";

export default function SettingsPage() {
  const agent = useAgent();
  const router = useRouter();
  const [p, setP] = useState({ name: agent?.name ?? "", phone: agent?.phone ?? "", agency: agent?.agency ?? "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [delPw, setDelPw] = useState("");

  async function save(body: Record<string, string>, okText: string) {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/account", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: d.error });
    setMsg({ ok: true, text: okText });
    router.refresh();
  }

  async function removeAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm("Бүртгэл, зар, зураг, үйлчлүүлэгч, холбосон Facebook хуудсууд бүгд бүрмөсөн устана. Буцаах боломжгүй. Үргэлжлүүлэх үү?")) return;
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/account", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: delPw }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      return setMsg({ ok: false, text: d.error || "Устгаж чадсангүй. Дахин оролдоно уу." });
    }
    try {
      localStorage.removeItem("fbpp.userToken"); // Facebook token kept by the manual posting page
    } catch {
      /* storage unavailable */
    }
    window.location.href = "/login";
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>Тохиргоо</h1>
          <p className="muted">Таны нэр, утас Facebook пост болон үйлчлүүлэгчид илгээх хуудсан дээр харагдана.</p>
        </div>
      </header>
      {msg && <p className={msg.ok ? "note ok-note" : "note err-note"}>{msg.text}</p>}
      <form className="card form-grid" onSubmit={(e) => { e.preventDefault(); save(p, "Профайл хадгалагдлаа."); }}>
        <h2 className="span-all">Профайл</h2>
        <label className="field"><span>Нэр</span><input type="text" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} maxLength={LIMITS.agentName} required /></label>
        <label className="field"><span>Утас</span><input type="text" inputMode="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} maxLength={LIMITS.phone} /></label>
        <label className="field"><span>Оффис</span><input type="text" value={p.agency} onChange={(e) => setP({ ...p, agency: e.target.value })} maxLength={LIMITS.agency} /></label>
        <label className="field"><span>Имэйл (нэвтрэх нэр)</span><input type="text" value={agent?.email ?? ""} disabled /></label>
        <div className="modal-actions span-all"><button className="btn primary" disabled={busy}>Хадгалах</button></div>
      </form>
      <form className="card form-grid" onSubmit={(e) => { e.preventDefault(); save(pw, "Нууц үг солигдлоо."); setPw({ currentPassword: "", newPassword: "" }); }}>
        <h2 className="span-all">Нууц үг солих</h2>
        <label className="field"><span>Одоогийн нууц үг</span><input type="password" autoComplete="current-password" maxLength={LIMITS.passwordMax} value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></label>
        <label className="field"><span>Шинэ нууц үг</span><input type="password" autoComplete="new-password" minLength={LIMITS.passwordMin} maxLength={LIMITS.passwordMax} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></label>
        <div className="modal-actions span-all"><button className="btn ghost" disabled={busy}>Нууц үг солих</button></div>
      </form>
      <section className="card">
        <h2>Жишээ өгөгдөл</h2>
        <p className="muted small">
          Апп-ыг туршихад зориулсан 7 зар, 6 үйлчлүүлэгч, үзлэг, группууд орно. Таны өөрийн бүртгэлд хүрэхгүй, Facebook-т гарахгүй,
          хүссэн үедээ нэг товчоор арилгана.
          {agent?.role !== "agent" && " «Салбар» хуудсанд 6 агенттай жишээ салбар харагдана. Арилгатал таны жинхэнэ салбарын оронд харагдах боловч тоонд нь нөлөөлөхгүй."}
        </p>
        <div className="sample-acts">
          <SampleButton className="btn primary">Жишээ өгөгдөл оруулах</SampleButton>
          <SampleButton remove className="btn ghost">Жишээг арилгах</SampleButton>
        </div>
      </section>
      <form className="card form-grid" onSubmit={removeAccount}>
        <h2 className="span-all">Бүртгэлээ устгах</h2>
        <p className="muted small span-all">
          Бүртгэл, зар, зураг, үйлчлүүлэгч, үзлэг, холбосон Facebook хуудас, чатботын яриа бүрмөсөн устана. Facebook дээр
          гарсан постууд тэндээ үлдэнэ. <a href="/data-deletion">Дэлгэрэнгүй</a>
        </p>
        <label className="field"><span>Нууц үгээ бичиж баталгаажуулна</span><input type="password" autoComplete="current-password" maxLength={LIMITS.passwordMax} value={delPw} onChange={(e) => setDelPw(e.target.value)} required /></label>
        <div className="modal-actions span-all"><button className="danger" disabled={busy || !delPw}>Бүртгэлээ устгах</button></div>
      </form>
    </div>
  );
}
