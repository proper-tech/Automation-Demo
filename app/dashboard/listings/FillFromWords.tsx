"use client";

import { useState } from "react";
import type { Filled } from "@/lib/ai";
import { Icon } from "../Icon";
import { useSpeech } from "./useSpeech";

// Say or paste what is known about the home, and the AI puts it into the form.
export function FillFromWords({ cost, ownAi, disabled, onFilled }: { cost: number | null; ownAi: string; disabled: boolean; onFilled: (f: Filled) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const speech = useSpeech((t) => setText((x) => (x ? `${x} ` : "") + t));

  async function fill() {
    speech.stop();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/ai/listing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      if (Object.keys(d.filled).length === 0) throw new Error("Байрны мэдээлэл олсонгүй. Үнэ, өрөө, талбай, дүүргийг нь хэлээд үзээрэй.");
      onFilled(d.filled);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="fillbox">
      <strong className="q">Ярьж эсвэл хуулж бөглөх</strong>
      <p className="hint">Байрныхаа тухай ярь, эсвэл эзний мессежийг хуулж тавь. AI доорх талбаруудыг бөглөнө.</p>
      <textarea rows={4} className="bigin" value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} aria-label="Байрны тухай"
        placeholder="Жишээ: Зайсанд 3 өрөө, 82 квадрат, 8 давхарт, 450 сая, шинэ засвартай" />
      {speech.listening && <p className="hint" role="status">Сонсож байна… ярьж дуусаад «Зогсоох» дарна уу.</p>}
      {(err || speech.error) && <p className="err" role="alert">{err || speech.error}</p>}
      <div className="aibar">
        {speech.supported && (
          <button type="button" className={speech.listening ? "big primary" : "big ghost"} onClick={speech.listening ? speech.stop : speech.start} disabled={busy}>
            <Icon name={speech.listening ? "stop" : "mic"} /> {speech.listening ? "Зогсоох" : "Ярих"}
          </button>
        )}
        <button type="button" className={speech.listening ? "big ghost" : "big primary"} onClick={fill} disabled={busy || disabled || !text.trim()}>
          {busy ? "AI уншиж байна…" : "Талбаруудыг бөглөх"}
        </button>
        {ownAi ? <span className="cost">Таны {ownAi}</span> : cost !== null && <span className="cost">≈{cost} кредит</span>}
      </div>
    </div>
  );
}
