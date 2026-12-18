"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Listing, Status } from "@/lib/listings";
import { DEAL_LABEL, formatPrice, PROPERTY_LABEL, STATUS_LABEL } from "@/lib/postText";

const FILTERS: { key: Status | "all"; label: string }[] = [
  { key: "all", label: "Бүгд" },
  { key: "draft", label: "Ноорог" },
  { key: "ready", label: "Бэлэн" },
  { key: "posted", label: "Пост хийсэн" },
  { key: "sold", label: "Зарагдсан" },
];

export default function Dashboard() {
  const [all, setAll] = useState<Listing[]>([]);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/listings", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
      setAll(data.listings);
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function setStatus(l: Listing, status: Status) {
    setAll((list) => list.map((x) => (x.id === l.id ? { ...x, status } : x)));
    const res = await fetch(`/api/listings/${l.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) setErr("Төлөв солиход алдаа гарлаа");
    load();
  }

  async function remove(l: Listing) {
    if (!window.confirm(`"${l.title}" зарыг устгах уу?`)) return;
    await fetch(`/api/listings/${l.id}`, { method: "DELETE" });
    load();
  }

  const counts = Object.fromEntries(
    FILTERS.map((f) => [f.key, f.key === "all" ? all.length : all.filter((l) => l.status === f.key).length]),
  );
  const needle = q.trim().toLowerCase();
  const shown = all.filter(
    (l) =>
      (filter === "all" || l.status === filter) &&
      (!needle ||
        [l.title, l.district, l.address, l.agentName].some((s) => s.toLowerCase().includes(needle))),
  );

  return (
    <main className="wrap wide">
      <header className="top dash-top">
        <div>
          <h1>Агентын самбар</h1>
          <p className="muted">Зараа оруулж, удирдаад Facebook пост руу шууд илгээнэ.</p>
        </div>
        <Link href="/dashboard/new" className="btn primary">
          + Шинэ зар
        </Link>
      </header>

      <section className="stats">
        {FILTERS.slice(1).map((f) => (
          <div key={f.key} className={`stat s-${f.key}`}>
            <span className="muted small">{STATUS_LABEL[f.key as Status]}</span>
            <strong>{counts[f.key]}</strong>
          </div>
        ))}
      </section>

      <div className="toolbar">
        <div className="tabs">
          {FILTERS.map((f) => (
            <button key={f.key} className={filter === f.key ? "tab on" : "tab"} onClick={() => setFilter(f.key)}>
              {f.label} <span className="muted">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <input type="text" placeholder="Хайх: гарчиг, дүүрэг, агент…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {err && <p className="err">{err}</p>}
      {loading ? (
        <p className="muted">Ачаалж байна…</p>
      ) : shown.length === 0 ? (
        <div className="card empty">
          {all.length === 0 ? (
            <>
              <p>Одоогоор зар алга.</p>
              <Link href="/dashboard/new" className="btn primary">
                Эхний зараа оруулах
              </Link>
            </>
          ) : (
            <p className="muted">Шүүлтүүрт тохирох зар алга.</p>
          )}
        </div>
      ) : (
        <ul className="listings">
          {shown.map((l) => (
            <li key={l.id} className="listing">
              <Link href={`/dashboard/${l.id}`} className="cover">
                {l.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/uploads/${l.images[0]}`} alt="" />
                ) : (
                  <span className="noimg">Зураггүй</span>
                )}
                <span className={`chip s-${l.status}`}>{STATUS_LABEL[l.status]}</span>
                {l.images.length > 1 && <span className="imgcount">📷 {l.images.length}</span>}
              </Link>
              <div className="lbody">
                <span className="muted small">
                  {DEAL_LABEL[l.dealType]} · {PROPERTY_LABEL[l.propertyType]}
                  {l.district && ` · ${l.district}`}
                </span>
                <Link href={`/dashboard/${l.id}`} className="ltitle">
                  {l.title}
                </Link>
                <span className="price">
                  {formatPrice(l.price, l.currency) || <em className="muted">Үнэ тодорхойгүй</em>}
                  {l.price !== null && l.dealType === "rent" && <span className="muted small"> / сар</span>}
                </span>
                <span className="muted small">
                  {[l.areaSqm !== null && `${l.areaSqm} м²`, l.rooms !== null && `${l.rooms} өрөө`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <div className="lactions">
                <select value={l.status} onChange={(e) => setStatus(l, e.target.value as Status)}>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <Link href={`/?listing=${l.id}`} className="btn small-btn">
                  Facebook-т пост хийх
                </Link>
                <Link href={`/dashboard/${l.id}`} className="btn ghost small-btn">
                  Засах
                </Link>
                <button className="danger" onClick={() => remove(l)}>
                  Устгах
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
