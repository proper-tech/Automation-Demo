"use client";

import { useEffect, useState } from "react";
import { Loading } from "../Loading";

type Usage = {
  allowance: number;
  used: number;
  remaining: number;
  daysLeft: number;
  savedByCache: number;
  byFeature: Record<string, { count: number; credits: number }>;
  recent: {
    id: string;
    at: string;
    feature: string;
    model: string;
    credits: number;
    costUsd: number;
    cacheHit: boolean;
  }[];
  prices: Record<string, number>;
  ownAi: string | null;
};

const LABEL: Record<string, string> = {
  describe: "AI тайлбар бичих",
  compare: "Үнийн харьцуулалтыг тайлбарлах",
  enhance: "Зураг гэрэлтүүлэх",
  chatbot: "Чатбот хариулт",
};

export default function UsagePage() {
  const [u, setU] = useState<Usage | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/usage", { cache: "no-store" })
      .then((r) => r.json())
      .then(setU)
      .catch((e) => setErr((e as Error).message));
  }, []);

  if (err) return <div className="page"><p className="err">{err}</p></div>;
  if (!u) return <Loading rows={2} narrow />;

  const pct = Math.min(100, Math.round((u.used / Math.max(1, u.allowance)) * 100));
  const level = pct >= 100 ? "full" : pct >= 80 ? "high" : pct >= 50 ? "mid" : "low";

  return (
    <div className="page narrow simple">
      <header className="page-head">
        <div>
        <h1>AI кредит</h1>
        <p className="muted">
          AI ашигладаг үйлдэл бүр бага хэмжээний кредит зарцуулна. Сар бүрийн 1-нд кредит шинэчлэгдэнэ. Зураг
          гэрэлтүүлэх, дуугаар бичих нь үнэгүй.
        </p>
        {u.ownAi && <p className="note">Та өөрийн {u.ownAi} түлхүүрээ холбосон тул AI ашиглахад кредит хасагдахгүй. Төлбөрийг {u.ownAi} талд шууд төлнө.</p>}
        </div>
      </header>

      <section className="card">
        <div className="balance">
          <div>
            <span className="muted">Энэ сард үлдсэн</span>
            <strong className="bignum">{u.remaining}</strong>
            <span className="muted">/ {u.allowance} кредит</span>
          </div>
          <span className="muted">{u.daysLeft} хоногийн дараа шинэчлэгдэнэ</span>
        </div>
        <div className={`meter ${level}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${pct}%` }} />
        </div>
        {level !== "low" && (
          <p className={level === "full" ? "note err-note" : "note"}>
            {level === "full"
              ? "Энэ сарын кредит дууссан. AI тайлбар дараа сараас ажиллана. Зураг гэрэлтүүлэх үргэлжлэн ажиллана."
              : `Кредитийн ${pct}%-ийг ашигласан байна.`}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Юунд зарцуулсан бэ (энэ сар)</h2>
        <table className="usage">
          <thead>
            <tr>
              <th>Үйлдэл</th>
              <th>Нэг удаагийн үнэ</th>
              <th>Хэдэн удаа</th>
              <th>Нийт кредит</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(LABEL).map(([k, label]) => (
              <tr key={k}>
                <td>{label}</td>
                <td>{u.prices[k] ? `≈${u.prices[k]}` : "Үнэгүй"}</td>
                <td>{u.byFeature[k]?.count ?? 0}</td>
                <td>{u.byFeature[k]?.credits ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {u.savedByCache > 0 && (
          <p className="hint">{u.savedByCache} удаа өмнөх үр дүнг дахин ашигласан тул кредит зарцуулаагүй.</p>
        )}
      </section>

      {u.recent.length > 0 && (
        <section className="card">
          <h2>Сүүлийн үйлдлүүд</h2>
          <ul className="recent">
            {u.recent.map((r) => (
              <li key={r.id}>
                <span>{LABEL[r.feature] ?? r.feature}</span>
                <span className="muted small">
                  {new Date(r.at).toLocaleString("mn-MN", { dateStyle: "medium", timeStyle: "short" })}
                </span>
                <strong>{r.cacheHit ? "0 (дахин ашигласан)" : `${r.credits} кредит`}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
