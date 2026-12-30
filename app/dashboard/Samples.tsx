"use client";

import { useState } from "react";
import { useAgent } from "./AgentContext";

// Loads or removes the sample records (lib/samples.ts), then reopens the page so every list is read again.
export function SampleButton({ remove, className = "pill soft", children }: { remove?: boolean; className?: string; children: React.ReactNode }) {
  const agent = useAgent();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function run() {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/samples", { method: remove ? "DELETE" : "POST" }).catch(() => null);
    if (r?.ok) {
      // Brokers and admins land on the sample branch. Admins are switched to the menu that has it.
      const branch = !remove && agent?.role !== "agent";
      if (branch && agent?.role === "admin") document.cookie = "view=agent; path=/; max-age=31536000; samesite=lax";
      return window.location.assign(branch ? "/dashboard/branch" : "/dashboard");
    }
    setErr("Болсонгүй. Интернэтээ шалгаад дахин дарна уу.");
    setBusy(false);
  }

  return (
    <>
      <button type="button" className={className} onClick={run} disabled={busy}>
        {busy ? (remove ? "Арилгаж байна…" : "Оруулж байна…") : children}
      </button>
      {err && <span className="err" role="alert">{err}</span>}
    </>
  );
}

export function SampleBar() {
  return (
    <div className="sample-bar">
      <span>Жишээ өгөгдөл, Facebook-т гарахгүй.</span>
      <SampleButton remove className="link">Арилгах</SampleButton>
    </div>
  );
}
