"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LIMITS } from "@/lib/limits";

type Mode = "login" | "signup" | "reset";
const BUTTON: Record<Mode, string> = { login: "Нэвтрэх", signup: "Бүртгэл үүсгэх", reset: "Нууц үг хадгалах" };

// token: the one-time code from an invite or reset link. email: fixed by that link.
export default function AuthForm({ mode, token, email }: { mode: Mode; token?: string; email?: string }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: email ?? "", password: "", phone: "", agency: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // Someone choosing a new password sees what they type, so there is no second field to fill in.
  const [show, setShow] = useState(mode !== "login");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/account/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Алдаа гарлаа. Дахин оролдоно уу.");
      const next = new URLSearchParams(window.location.search).get("next");
      if (mode === "reset") router.push("/login?reset=1");
      else router.push(next && next.startsWith("/dashboard") ? next : "/dashboard");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {mode === "signup" && (
        <label className="field">
          <span>Нэр</span>
          <input type="text" value={f.name} onChange={set("name")} autoComplete="name" maxLength={LIMITS.agentName} required />
        </label>
      )}
      <label className="field">
        <span>Имэйл</span>
        <input type="email" value={f.email} onChange={set("email")} autoComplete="username" maxLength={LIMITS.email} readOnly={Boolean(email)} required />
      </label>
      {/* The show/hide button sits outside the label, so a tap on "Нууц үг" always lands in the input. */}
      <div className="field">
        <label htmlFor="password">{mode === "reset" ? "Шинэ нууц үг" : "Нууц үг"}</label>
        <div className="pw">
          <input
            id="password"
            type={show ? "text" : "password"}
            value={f.password}
            onChange={set("password")}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-describedby={mode === "login" ? undefined : "password-hint"}
            minLength={mode === "login" ? undefined : LIMITS.passwordMin}
            maxLength={LIMITS.passwordMax}
            required
          />
          <button type="button" className="pw-toggle" onClick={() => setShow((v) => !v)}>
            {show ? "Нуух" : "Харах"}
          </button>
        </div>
        {mode !== "login" && <small id="password-hint">{LIMITS.passwordMin}–{LIMITS.passwordMax} тэмдэгт</small>}
      </div>
      {mode === "signup" && (
        <>
          <label className="field">
            <span>Утас (пост дээр харагдана)</span>
            <input type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" maxLength={LIMITS.phone} />
          </label>
          <label className="field">
            <span>Компани (заавал биш)</span>
            <input type="text" value={f.agency} onChange={set("agency")} autoComplete="organization" maxLength={LIMITS.agency} />
          </label>
        </>
      )}
      {err && <p className="note err-note" role="alert">{err}</p>}
      <button className="big primary wide" disabled={busy}>{busy ? "Түр хүлээнэ үү…" : BUTTON[mode]}</button>
      {mode === "signup" && (
        <p className="muted small">
          Бүртгүүлснээр <Link href="/privacy">нууцлалын бодлоготой</Link> танилцсанд тооцно.
        </p>
      )}
    </form>
  );
}
