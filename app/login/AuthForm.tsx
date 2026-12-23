"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LIMITS } from "@/lib/limits";
import { Logo } from "../components/Logo";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "", phone: "", agency: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/account/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(f),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Алдаа гарлаа");
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/dashboard") ? next : "/dashboard");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth-side">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="auth-photo" src="/login-penthouse.jpg" alt="" />
        <div className="auth-brand"><Logo /></div>
        <div className="auth-copy">
          <h2>Үл хөдлөх хөрөнгийн агентын ажлын орчин</h2>
          <ul>
            <li>Зараа 4 алхмаар оруулаад «Нийтлэх» дарахад Facebook, Instagram-д өөрөө гарна</li>
            <li>Үйлчлүүлэгчдээ бүртгээд, хэзээ залгахаа сануулна</li>
            <li>Тохирох байрыг үйлчлүүлэгч бүрт автоматаар санал болгоно</li>
            <li>Үзлэгийн хуваарь, хийсэн гэрээ, шимтгэлийн орлогоо хянана</li>
          </ul>
        </div>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <h1>{mode === "login" ? "Нэвтрэх" : "Бүртгүүлэх"}</h1>
        <p className="muted">
          {mode === "login" ? "Өөрийн бүртгэлээр нэвтэрнэ үү." : "Хувийн ажлын орчноо үүсгэнэ үү."}
        </p>
        {mode === "signup" && (
          <label className="field">
            <span>Нэр</span>
            <input type="text" value={f.name} onChange={set("name")} autoComplete="name" maxLength={LIMITS.agentName} required />
          </label>
        )}
        <label className="field">
          <span>Имэйл</span>
          <input type="email" value={f.email} onChange={set("email")} autoComplete="email" maxLength={LIMITS.email} required />
        </label>
        <label className="field">
          <span>Нууц үг</span>
          <div className="pw">
            <input
              type={show ? "text" : "password"}
              value={f.password}
              onChange={set("password")}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={mode === "signup" ? LIMITS.passwordMin : undefined}
              maxLength={LIMITS.passwordMax}
              required
            />
            <button type="button" className="link" onClick={() => setShow((v) => !v)}>
              {show ? "Нуух" : "Харах"}
            </button>
          </div>
          {mode === "signup" && <small className="muted">{LIMITS.passwordMin}–{LIMITS.passwordMax} тэмдэгт</small>}
        </label>
        {mode === "signup" && (
          <div className="cols2">
            <label className="field">
              <span>Утас</span>
              <input type="text" inputMode="tel" value={f.phone} onChange={set("phone")} maxLength={LIMITS.phone} placeholder="Пост дээр харагдана" />
            </label>
            <label className="field">
              <span>Компани (заавал биш)</span>
              <input type="text" value={f.agency} onChange={set("agency")} maxLength={LIMITS.agency} />
            </label>
          </div>
        )}
        {err && <p className="note err-note">{err}</p>}
        <button className="big primary wide" disabled={busy}>
          {busy ? "Түр хүлээнэ үү…" : mode === "login" ? "Нэвтрэх" : "Бүртгүүлэх"}
        </button>
        <p className="muted center">
          {mode === "login" ? (
            <>
              Бүртгэлгүй юу? <Link href="/signup">Бүртгүүлэх</Link>
            </>
          ) : (
            <>
              Бүртгэлтэй юу? <Link href="/login">Нэвтрэх</Link>
            </>
          )}
        </p>
        <p className="muted small center">
          {mode === "signup" && "Бүртгүүлснээр нууцлалын бодлоготой танилцсанд тооцно. "}
          <Link href="/privacy">Нууцлалын бодлого</Link>
        </p>
      </form>
    </main>
  );
}
