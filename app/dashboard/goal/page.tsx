"use client";

import { useState } from "react";
import type { GoalTargets } from "@/lib/goals";
import { moneyShort } from "@/lib/format";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";

type Data = {
  month: string;
  daysLeft: number;
  goal: GoalTargets;
  done: { commission: number; commissionUsd: number; deals: number; listings: number };
};

const ROWS = [
  { key: "commission", label: "Шимтгэл", show: (n: number) => moneyShort(n) },
  { key: "deals", label: "Хийсэн гэрээ", show: (n: number) => String(n) },
  { key: "listings", label: "Шинэ зар", show: (n: number) => String(n) },
] as const;

export default function GoalPage() {
  const { data, setData, err } = useLoad<Data>("/api/goal");
  const [editing, setEditing] = useState(false);

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={2} />;

  const { goal, done, daysLeft } = data;
  const set = ROWS.filter((r) => goal[r.key]);
  const month = Number(data.month.slice(5));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{month}-р сарын зорилго</h1>
          <p className="muted">{daysLeft === 0 ? "Өнөөдөр сарын сүүлийн өдөр." : `Сар дуусахад ${daysLeft} хоног үлдлээ.`}</p>
        </div>
        {set.length > 0 && !editing && (
          <button className="btn ghost" onClick={() => setEditing(true)}><Icon name="edit" /> Зорилго өөрчлөх</button>
        )}
      </header>

      {editing || set.length === 0 ? (
        <GoalForm
          goal={goal}
          onCancel={set.length > 0 ? () => setEditing(false) : undefined}
          onSaved={(g) => { setData({ ...data, goal: g }); setEditing(false); }}
        />
      ) : (
        <section className="card goal-list">
          {set.map((r) => {
            const target = goal[r.key]!;
            const now = done[r.key];
            const pct = Math.floor((now / target) * 100);
            return (
              <div key={r.key} className={pct >= 100 ? "goal-row reached" : "goal-row"}>
                <div className="goal-top">
                  <h2>{r.label}</h2>
                  <strong>{pct}%</strong>
                </div>
                <div className="goal-bar" role="progressbar" aria-label={r.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pct, 100)}>
                  <span style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
                <p>
                  <strong>{r.show(now)}</strong> <span className="muted">/ {r.show(target)}</span>
                  <span className="goal-left">
                    {pct >= 100 ? <><Icon name="check" /> Зорилгодоо хүрлээ</> : `${r.show(target - now)} дутуу`}
                  </span>
                </p>
              </div>
            );
          })}
          {done.commissionUsd > 0 && (
            <p className="muted small">Доллараар авсан {moneyShort(done.commissionUsd, "USD")} шимтгэлийг төгрөгийн дүнд оруулаагүй.</p>
          )}
        </section>
      )}
      <p className="muted small">
        Гэрээ, шимтгэлийг «Миний зарууд» хэсэгт зараа «Зарагдсан» болгоход бичсэн үнэ, хувиас өөрөө тооцно.
      </p>
    </div>
  );
}

function GoalForm({ goal, onCancel, onSaved }: { goal: GoalTargets; onCancel?: () => void; onSaved: (g: GoalTargets) => void }) {
  // Commission is typed in millions, so nobody has to count zeros.
  const [mln, setMln] = useState(goal.commission ? String(goal.commission / 1e6).replace(".", ",") : "");
  const [deals, setDeals] = useState(goal.deals ? String(goal.deals) : "");
  const [listings, setListings] = useState(goal.listings ? String(goal.listings) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const million = Number(mln.trim().replace(",", "."));
    const counts = [deals, listings].map((v) => v.trim());
    if (!Number.isFinite(million) || million < 0 || counts.some((v) => !/^\d*$/.test(v))) return setErr("Зөвхөн тоо бичнэ үү");
    if (!million && counts.every((v) => !Number(v))) return setErr("Дор хаяж нэг зорилго бичнэ үү");
    setBusy(true);
    setErr("");
    const r = await fetch(`/api/goal?tz=${new Date().getTimezoneOffset()}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commission: Math.round(million * 1e6), deals: counts[0], listings: counts[1] }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr("Хадгалж чадсангүй. Интернэтээ шалгаад дахин дарна уу.");
    onSaved((await r.json()).goal);
  }

  const count = (label: string, value: string, setValue: (v: string) => void, example: string) => (
    <label className="field">
      <span>{label}</span>
      <input type="text" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} maxLength={LIMITS.goalCount} placeholder={example} />
    </label>
  );

  return (
    <form className="card goal-form" onSubmit={save}>
      <h2>Энэ сард юунд хүрэхийг хүсэж байна вэ?</h2>
      <p className="muted">Хүссэнээ л бөглөөрэй. Дараагийн саруудад мөн энэ зорилго хэвээр үлдэнэ.</p>
      <div className="goal-fields">
        <label className="field">
          <span>Шимтгэл, сая төгрөгөөр</span>
          <input type="text" inputMode="decimal" value={mln} onChange={(e) => setMln(e.target.value)} maxLength={8} placeholder="Жишээ: 10" />
        </label>
        {count("Хэдэн гэрээ хийх", deals, setDeals, "Жишээ: 2")}
        {count("Хэдэн шинэ зар оруулах", listings, setListings, "Жишээ: 8")}
      </div>
      {err && <p className="note err-note" role="alert">{err}</p>}
      <div className="modal-actions">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Болих</button>}
        <button className="btn primary" disabled={busy}>Хадгалах</button>
      </div>
    </form>
  );
}
