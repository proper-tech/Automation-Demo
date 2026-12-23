"use client";

import { useEffect, useRef, useState } from "react";
import type { Explanation } from "@/lib/ai";
import type { Comparison } from "@/lib/comparison";
import { moneyShort } from "@/lib/format";
import type { Point } from "@/lib/geo";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../Icon";
import PriceMap, { type Pin } from "./PriceMap";

// An ordinary Google Maps link: needs no key. Google opens the street photo closest to the point.
const streetView = (p: Point) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lng}`;

const EMPTY = { place: "", price: "", areaSqm: "", url: "" };

// Within 3% counts as the same (see diffText in lib/comparison.ts, which the server uses for the AI's facts).
function Diff({ pct }: { pct: number }) {
  const same = Math.abs(pct) <= 3;
  return (
    <strong className={`diff ${same ? "same" : pct > 0 ? "over" : "under"}`}>
      {same ? "Ойролцоо үнэтэй" : `${Math.abs(pct)}% ${pct > 0 ? "өндөр" : "бага"}`}
    </strong>
  );
}

// One listing's price next to the district's official average and nearby listings the agent typed in.
export default function PriceCompare({ initial }: { initial: Comparison }) {
  const [c, setC] = useState(initial);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState<"" | "save" | "ai">("");
  // What the next tap on the map places: the listing itself ("own") or a nearby listing's id.
  const [placing, setPlacing] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [ai, setAi] = useState<Explanation | null>(null);

  // The button that starts placing can be far from the map, most of all on a phone.
  const mapBox = useRef<HTMLDivElement>(null);
  useEffect(() => { if (placing) mapBox.current?.scrollIntoView({ block: "center" }); }, [placing]);

  const path = `/api/listings/${c.listingId}/comparison`;
  const money = (n: number) => moneyShort(n, c.currency);
  const { district, nearby } = c;

  async function send(what: "save" | "ai", url: string, init: RequestInit, keepAi = false) {
    setBusy(what);
    setErr("");
    try {
      const r = await fetch(url, init);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Алдаа (${r.status})`);
      if (d.comparison) {
        setC(d.comparison);
        if (!keepAi) setAi(null); // it described the earlier numbers
      }
      return d;
    } catch (e) {
      setErr(e instanceof TypeError ? "Интернэтээ шалгаад дахин оролдоно уу." : (e as Error).message);
      return null;
    } finally {
      setBusy("");
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const d = await send("save", path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    if (!d) return;
    setF(EMPTY);
    setPlacing(d.added);
  }

  async function place(p: Point) {
    const item = placing === "own" ? "" : `?item=${placing}`;
    const d = await send("save", path + item, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ location: p }) }, true);
    if (d) setPlacing(null);
  }

  async function explain() {
    const d = await send("ai", path, { method: "PUT" });
    if (d) setAi(d.explanation);
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const pins: Pin[] = nearby.items.flatMap((i) =>
    i.location ? [{ ...i.location, id: i.id, kind: i.counts ? "near" as const : "old" as const, label: money(i.price), title: `${i.place} · ${i.areaSqm} м² · ${money(i.perSqm)}/м²` }] : []);
  if (c.location) pins.push({ ...c.location, id: "own", kind: "own", label: c.price ? `Таны зар · ${money(c.price)}` : "Таны зар", title: "Таны зар" });
  const placingItem = nearby.items.find((i) => i.id === placing);

  return (
    <div className="compare">
      <h3>Үнийн харьцуулалт{c.perSqm !== null && <span className="muted"> · Таны зар {money(c.perSqm)}/м²</span>}</h3>

      <ul className="compare-rows">
        {district.reason === null ? (
          district.refs.map((r) => (
            <li key={r.label}>
              <span>
                {district.name} дүүргийн дундаж, {r.label.toLowerCase()}
                <span className="muted small">{money(r.value)}{district.unit === "sqm" ? "/м²" : " / сар"}</span>
              </span>
              <Diff pct={r.diffPct} />
            </li>
          ))
        ) : (
          <li className="muted">{district.reason}</li>
        )}
        <li>
          <span>
            Ойролцоох зарууд
            <span className="muted small">
              {nearby.median !== null ? `${nearby.items.filter((i) => i.counts).length} зарын голч үнэ ${money(nearby.median)}/м²`
                : `Дүгнэхэд ${nearby.items.length ? "дахин " : ""}${nearby.needed} зар хэрэгтэй`}
              {nearby.median !== null && c.perSqm === null && ". Үнэ, талбайгаа оруулбал харьцуулна."}
            </span>
          </span>
          {nearby.diffPct !== null && <Diff pct={nearby.diffPct} />}
          <button type="button" className="btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Хаах" : nearby.items.length ? `Заруудыг харах (${nearby.items.length})` : "Зар нэмэх"}
          </button>
        </li>
      </ul>

      {open && (
        <div className="nearby">
          {nearby.items.length > 0 && (
            <ul>
              {nearby.items.map((i) => (
                <li key={i.id}>
                  <span>
                    {i.url ? <a href={i.url} target="_blank" rel="noopener noreferrer nofollow">{i.place}</a> : i.place}
                    <span className="muted small">
                      {money(i.price)} · {i.areaSqm} м² · {money(i.perSqm)}/м²{!i.counts && " · 90 хоногоос хуучин тул тооцоогүй"}
                    </span>
                  </span>
                  {i.location && <a className="btn-sm" href={streetView(i.location)} target="_blank" rel="noopener noreferrer">Street View</a>}
                  <button type="button" className="btn-sm" aria-label={`${i.place}: байршлыг газрын зурагт тэмдэглэх`} disabled={busy !== ""} onClick={() => setPlacing(i.id)}>
                    <Icon name="map" /> Байршил
                  </button>
                  <button type="button" className="iconbtn" aria-label={`${i.place} зарыг хасах`} disabled={busy !== ""} onClick={() => { if (placing === i.id) setPlacing(null); send("save", `${path}?item=${i.id}`, { method: "DELETE" }); }}>
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={add}>
            <p className="muted small">Ойролцоох, төстэй зарыг unegui.mn зэрэг сайтаас олоод үнэ, талбайг нь бичээрэй. 3 ба түүнээс дээш зартай бол дүгнэлт гарна.</p>
            <div className="nearby-fields">
              <label className="field">
                <span>Байршил</span>
                <input type="text" value={f.place} onChange={set("place")} maxLength={LIMITS.comparablePlace} placeholder="Жишээ: 13-р хороолол" required />
              </label>
              <label className="field">
                <span>Үнэ ({c.currency === "MNT" ? "₮" : c.currency}{c.rent ? ", сард" : ""})</span>
                <input type="text" inputMode="decimal" value={f.price} onChange={set("price")} maxLength={LIMITS.price} placeholder={c.currency === "MNT" ? (c.rent ? "Жишээ: 1800000" : "Жишээ: 350000000") : ""} required />
              </label>
              <label className="field">
                <span>Талбай (м²)</span>
                <input type="text" inputMode="decimal" value={f.areaSqm} onChange={set("areaSqm")} maxLength={LIMITS.areaSqm} placeholder="Жишээ: 72" required />
              </label>
              <label className="field">
                <span>Зарын холбоос (заавал биш)</span>
                <input type="text" inputMode="url" value={f.url} onChange={set("url")} maxLength={LIMITS.link} placeholder="unegui.mn/adv/..." />
              </label>
            </div>
            <button className="btn primary" disabled={busy !== ""}><Icon name="plus" /> {busy === "save" ? "Хадгалж байна…" : "Зар нэмэх"}</button>
          </form>
        </div>
      )}

      {(pins.length > 0 || placing) && (
        <div ref={mapBox}>
          {placing && (
            <p className="note place-note" role="status">
              <span>{placingItem ? `«${placingItem.place}» зар хаана байна?` : "Таны зар хаана байна?"} Газрын зураг дээр дарж тэмдэглэнэ үү.</span>
              <button type="button" className="btn-sm" onClick={() => setPlacing(null)}>Болих</button>
            </p>
          )}
          <PriceMap pins={pins} start={c.location ?? c.mapStart} onPick={placing && !busy ? place : null} />
        </div>
      )}
      <p className="map-actions">
        {placing !== "own" && (
          <button type="button" className="btn-sm" disabled={busy !== ""} onClick={() => setPlacing("own")}>
            <Icon name="map" /> {c.location ? "Байршил засах" : "Байршлаа газрын зурагт тэмдэглэх"}
          </button>
        )}
        {c.location && <a className="btn-sm" href={streetView(c.location)} target="_blank" rel="noopener noreferrer"><Icon name="camera" /> Google Street View</a>}
      </p>

      {(district.refs.length > 0 || nearby.diffPct !== null) && (
        ai ? (
          <div className="compare-ai" role="status">
            <p><Icon name="spark" /> <span>{ai.summary || "Харьцуулалт дээр харагдаж байна."}</span></p>
            {ai.advice && <p><Icon name="check" /> <span>{ai.advice}</span></p>}
          </div>
        ) : (
          <button type="button" className="btn-sm" disabled={busy !== ""} onClick={explain}>
            <Icon name="spark" /> {busy === "ai" ? "AI бодож байна…" : "AI-аар тайлбарлуулах (≈2 кредит)"}
          </button>
        )
      )}
      {err && <p className="field-err" role="alert">{err}</p>}
      {district.reason === null && (
        <p className="muted small">
          Дүүргийн дундаж: <a href="https://www.1212.mn" target="_blank" rel="noopener noreferrer">Үндэсний статистикийн хороо</a>, {district.month.replace("-", ".")} сар. Зарласан үнийн дундаж, давхар, засварыг тооцоогүй.
        </p>
      )}
    </div>
  );
}
