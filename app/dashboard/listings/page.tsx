"use client";

import Link from "next/link";
import { WhoSuits } from "./WhoSuits";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Listing, Status } from "@/lib/listings";
import { moneyShort } from "@/lib/format";
import { DEAL_LABEL, formatPrice, PROPERTY_LABEL, STATUS_LABEL } from "@/lib/postText";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { LIMITS } from "@/lib/limits";
import { AnimatePresence, motion } from "motion/react";
import { SwapIcon } from "../motion";
import { Select } from "../../components/Select";

type SortKey = "updated" | "priceAsc" | "priceDesc" | "area";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "updated", label: "Сүүлд шинэчилсэн" },
  { key: "priceAsc", label: "Үнэ: багаас их" },
  { key: "priceDesc", label: "Үнэ: ихээс бага" },
  { key: "area", label: "Талбай: томоос" },
];
// Listings with no price or area go to the end whichever way the list is sorted.
const last = (v: number | null, dir: 1 | -1) => (v === null ? Infinity : v * dir);
function sortListings(list: Listing[], key: SortKey) {
  const out = [...list];
  if (key === "updated") out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (key === "priceAsc") out.sort((a, b) => last(a.price, 1) - last(b.price, 1));
  if (key === "priceDesc") out.sort((a, b) => last(a.price, -1) - last(b.price, -1));
  if (key === "area") out.sort((a, b) => last(a.areaSqm, -1) - last(b.areaSqm, -1));
  return out;
}

const FILTERS: { key: Status | "all"; label: string }[] = [
  { key: "all", label: "Бүгд" },
  { key: "draft", label: "Ноорог" },
  { key: "ready", label: "Хүлээгдэж буй" },
  { key: "posted", label: "Facebook-т гарсан" },
  { key: "sold", label: "Зарагдсан" },
];

export default function ListingsPage() {
  const router = useRouter();
  const [all, setAll] = useState<Listing[]>([]);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const [selling, setSelling] = useState<Listing | null>(null);
  const [sort, setSort] = useState<SortKey>("updated");
  const [copiedId, setCopiedId] = useState("");
  // Set after the listing form saves: ?sent=<id> (just published) or ?saved=<id> (edits or a draft).
  const [justSaved, setJustSaved] = useState<{ id: string; sent: boolean } | null>(null);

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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sent = params.get("sent");
    const saved = params.get("saved");
    const status = params.get("status");
    if (sent || saved) setJustSaved({ id: (sent || saved)!, sent: !!sent });
    if (status && FILTERS.some((f) => f.key === status)) setFilter(status as Status);
    if (sent || saved || status) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function publish(l: Listing) {
    const gaps = [l.images.length === 0 && "зураг", l.price === null && "үнэ"].filter(Boolean);
    if (gaps.length && !window.confirm(`Энэ зарт ${gaps.join(", ")} алга. Тэгсэн ч нийтлэх үү?`)) return;
    await patch(l, { status: "ready" });
    setJustSaved({ id: l.id, sent: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function flash(text: string) {
    setToast(text);
    setTimeout(() => setToast(""), 2500);
  }

  async function patch(l: Listing, body: Record<string, unknown>) {
    const res = await fetch(`/api/listings/${l.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) setErr("Хадгалахад алдаа гарлаа");
    await load();
  }

  async function remove(l: Listing) {
    if (!window.confirm(`"${l.title}" зарыг устгах уу? Буцаах боломжгүй.`)) return;
    await fetch(`/api/listings/${l.id}`, { method: "DELETE" });
    load();
  }

  async function duplicate(l: Listing) {
    const res = await fetch(`/api/listings/${l.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate" }),
    });
    const data = await res.json();
    if (res.ok) router.push(`/dashboard/listings/${data.listing.id}`);
  }

  async function copyLink(l: Listing) {
    const url = `${window.location.origin}/p/${l.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(l.id);
      setTimeout(() => setCopiedId((x) => (x === l.id ? "" : x)), 2000);
      flash("Холбоос хуулагдлаа. Messenger, Viber-ээр үйлчлүүлэгч рүүгээ илгээгээрэй.");
    } catch {
      window.prompt("Энэ холбоосыг хуулна уу:", url);
    }
  }

  const counts = Object.fromEntries(
    FILTERS.map((f) => [f.key, f.key === "all" ? all.length : all.filter((l) => l.status === f.key).length]),
  );
  const needle = q.trim().toLowerCase();
  const shown = sortListings(
    all.filter(
      (l) =>
        (filter === "all" || l.status === filter) &&
        (!needle || [l.title, l.district, l.address].some((s) => s.toLowerCase().includes(needle))),
    ),
    sort,
  );

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Миний зарууд</h1>
          <p className="muted wide-only">«Нийтлэх» дарсан зарыг систем таны Facebook хуудсанд өөрөө тавина.</p>
        </div>
      </header>

      {justSaved && (
        <SavedCard
          id={justSaved.id}
          sent={justSaved.sent}
          title={all.find((l) => l.id === justSaved.id)?.title ?? ""}
          onClose={() => setJustSaved(null)}
        />
      )}

      <div className="toolbar listing-tools">
        <div className="tabs">
          {FILTERS.map((f) => (
            <button key={f.key} className={filter === f.key ? "tab on" : "tab"} onClick={() => setFilter(f.key)}>
              {filter === f.key && (
                <motion.span layoutId="listing-tab" className="tab-pill" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
              )}
              <span className="tab-text">
                {f.label} <span className="tab-count">{counts[f.key]}</span>
              </span>
            </button>
          ))}
        </div>
        <Select
          className="fit sortsel"
          icon="sort"
          aria-label="Эрэмбэлэх"
          value={sort}
          onChange={setSort}
          options={SORTS.map((o) => ({ value: o.key, label: o.label }))}
        />
        <div className="search">
          <Icon name="search" />
          <input type="text" placeholder="Гарчиг, дүүрэг, хаягаар хайх" value={q} onChange={(e) => setQ(e.target.value)} maxLength={LIMITS.search} />
        </div>
      </div>

      {toast && <p className="toast">{toast}</p>}
      {err && <p className="note err-note">{err}</p>}
      {loading ? (
        <Loading rows={3} bare />
      ) : shown.length === 0 ? (
        <div className="card empty">
          {all.length === 0 ? (
            <>
              <span className="empty-icon"><Icon name="building" size={28} /></span>
              <h2>Одоогоор зар алга</h2>
              <p className="muted">Эхний зараа оруулахад 3–4 минут л болно.</p>
              <Link href="/dashboard/listings/new" className="btn primary">
                <Icon name="plus" /> Эхний зараа оруулах
              </Link>
            </>
          ) : (
            <>
              <p className="muted">{needle ? `«${q.trim()}» гэж хайхад тохирох зар алга.` : "Энэ төлөвт зар алга."}</p>
              <button className="btn ghost" onClick={() => { setQ(""); setFilter("all"); }}>Бүх зарыг харах</button>
            </>
          )}
        </div>
      ) : (
        <ul className="listings">
          {/* layout: cards glide to their new place when the sort, filter or search changes */}
          <AnimatePresence initial={false}>
          {shown.map((l) => (
            <motion.li
              key={l.id}
              className="listing"
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
            >
              <Link href={`/dashboard/listings/${l.id}`} className="cover">
                {l.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/uploads/${l.images[0]}`} alt="" />
                ) : (
                  <span className="noimg"><Icon name="building" size={28} /></span>
                )}
                <span className={`status floating s-${l.status}`}>{l.status === "sold" ? (l.dealType === "rent" ? "Түрээслэгдсэн" : "Зарагдсан") : STATUS_LABEL[l.status]}</span>
                {l.images.length > 1 && <span className="imgcount">{l.images.length} зураг</span>}
              </Link>
              <div className="lbody">
                <span className="price">
                  {formatPrice(l.price, l.currency) || <span className="muted">{DEAL_LABEL[l.dealType]}, үнэ тодорхойгүй</span>}
                  {l.price !== null && l.dealType === "rent" && <span className="muted small"> / сар</span>}
                </span>
                <Link href={`/dashboard/listings/${l.id}`} className="ltitle">
                  {l.title}
                </Link>
                <span className="facts">
                  <span>{PROPERTY_LABEL[l.propertyType]}</span>
                  {l.district && <span>{l.district}</span>}
                  {l.areaSqm !== null && <span>{l.areaSqm} м²</span>}
                  {l.rooms !== null && <span>{l.rooms} өрөө</span>}
                </span>
                {l.status === "posted" && l.postedAt && <span className="muted small">{shortDate(l.postedAt)}-нд нийтэлсэн</span>}
                {l.status === "sold" && l.soldPrice !== null && (
                  <span className="sold-line">
                    Зарсан: {moneyShort(l.soldPrice, l.currency)}
                    {l.commissionPct !== null && <>, шимтгэл {moneyShort((l.soldPrice * l.commissionPct) / 100, l.currency)}</>}
                  </span>
                )}
              </div>
              <div className="lactions">
                {/* One clear next step per status. Posting itself is done by the automation, never by hand. */}
                {l.status === "draft" && (
                  <button className="btn primary sm next" onClick={() => publish(l)}>
                    <Icon name="send" size={14} /> Нийтлэх
                  </button>
                )}
                {(l.status === "ready" || l.status === "posted") && (
                  <Link href={`/dashboard/listings/${l.id}/share`} className="btn soft sm next">
                    <Icon name="share" size={14} /> Группт тавих
                  </Link>
                )}
                {l.status === "sold" && (
                  <button className="btn ghost sm next" onClick={() => publish(l)}>
                    Дахин зарах
                  </button>
                )}
                {/* Expanding buttons: icon only until hovered or focused (labels always show on touch screens). */}
                <button className="btn ghost sm xbtn" onClick={() => copyLink(l)} aria-label="Үйлчлүүлэгчид илгээх холбоос хуулах">
                  <SwapIcon name={copiedId === l.id ? "check" : "link"} />
                  <span className="xbtn-label">{copiedId === l.id ? "Хуулсан" : "Холбоос хуулах"}</span>
                </button>
                {l.status !== "sold" && (
                  <button className="btn ghost sm xbtn" onClick={() => setSelling(l)} aria-label="Зарагдсан гэж тэмдэглэх">
                    <Icon name="money" size={14} />
                    <span className="xbtn-label">Зарагдсан</span>
                  </button>
                )}
                <details className="more-menu">
                  <summary>Бусад</summary>
                  <div className="menu">
                    <Link href={`/dashboard/listings/${l.id}`}><Icon name="edit" size={14} /> Засах</Link>
                    <a href={`/p/${l.id}`} target="_blank" rel="noreferrer"><Icon name="link" size={14} /> Нийтийн хуудсыг нээх</a>
                    <button onClick={() => duplicate(l)}><Icon name="copy" size={14} /> Хуулбарлах</button>
                    {(l.status === "ready" || l.status === "posted") && (
                      <Link href={`/dashboard/listings/${l.id}/clients`}><Icon name="users" size={14} /> Тохирох үйлчлүүлэгчид</Link>
                    )}
                    {l.status === "ready" && (
                      <button onClick={() => patch(l, { status: "draft" })}>
                        <Icon name="stop" size={14} /> Нийтлэхийг болих
                      </button>
                    )}
                    <button className="danger-text" onClick={() => remove(l)}><Icon name="trash" size={14} /> Устгах</button>
                  </div>
                </details>
              </div>
            </motion.li>
          ))}
          </AnimatePresence>
        </ul>
      )}

      {selling && (
        <SoldDialog
          listing={selling}
          onClose={() => setSelling(null)}
          onSave={async (soldPrice, commissionPct) => {
            await patch(selling, { status: "sold", soldPrice, commissionPct });
            setSelling(null);
            flash("Баяр хүргэе! Гэрээ бүртгэгдлээ.");
          }}
        />
      )}
    </div>
  );
}

function SoldDialog({
  listing,
  onClose,
  onSave,
}: {
  listing: Listing;
  onClose: () => void;
  onSave: (soldPrice: number | null, commissionPct: number | null) => Promise<void>;
}) {
  const [price, setPrice] = useState(listing.price !== null ? String(listing.price) : "");
  const [pct, setPct] = useState(listing.commissionPct !== null ? String(listing.commissionPct) : "3");
  const [busy, setBusy] = useState(false);
  const n = (v: string) => (v.trim() && Number.isFinite(Number(v.replace(/[\s,]/g, ""))) ? Number(v.replace(/[\s,]/g, "")) : null);
  const commission = n(price) !== null && n(pct) !== null ? (n(price)! * n(pct)!) / 100 : null;

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h2>{listing.dealType === "rent" ? "Түрээслэгдсэн гэж тэмдэглэх" : "Зарагдсан гэж тэмдэглэх"}</h2>
        <p className="muted">{listing.title}</p>
        <label className="field">
          <span>{listing.dealType === "rent" ? "Тохирсон сарын түрээс" : "Зарагдсан үнэ"}</span>
          <input type="text" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} maxLength={LIMITS.price} />
          <small className="muted">{moneyShort(n(price), listing.currency)}</small>
        </label>
        {listing.status === "posted" && (
          <p className="hint">Facebook дээрх пост нь үлдэнэ. Хэрэггүй бол Facebook дээрээс өөрөө устгана уу.</p>
        )}
        <label className="field">
          <span>Таны шимтгэл (%)</span>
          <input type="text" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} maxLength={LIMITS.commissionPct} />
        </label>
        {commission !== null && (
          <p className="commission">
            Таны орлого: <strong>{moneyShort(commission, listing.currency)}</strong>
          </p>
        )}
        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Болих</button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onSave(n(price), n(pct));
            }}
          >
            Хадгалах
          </button>
        </div>
      </div>
    </div>
  );
}

// Written out here: browsers without Mongolian dates print "Dec 23".
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}-р сарын ${d.getDate()}`;
};

// Shown right after saving, so the agent knows what happens next without asking anyone.
function SavedCard({ id, sent, title, onClose }: { id: string; sent: boolean; title: string; onClose: () => void }) {
  const people = <WhoSuits id={id} />;
  return (
    <section className={sent ? "card saved-card sent" : "card saved-card"} role="status">
      <button className="saved-close" onClick={onClose} aria-label="Хаах">×</button>
      {sent ? (
        <>
          <h2><Icon name="check" size={22} /> Боллоо. Таны зар нийтлэгдэхээр дараалалд орлоо.</h2>
          {title && <p className="muted">{title}</p>}
          {people}
          <ol className="journey-steps">
            <li className="done"><span className="n"><Icon name="check" size={16} /></span><div><strong>Хадгалагдсан</strong><span>Таны зар системд орсон.</span></div></li>
            <li className="now"><span className="n"><Icon name="clock" size={16} /></span><div><strong>Таны Facebook хуудсанд гарна</strong><span>Систем өөрөө нийтэлнэ, ихэвчлэн 1–2 минутын дотор. <Link href={`/dashboard/facebook?new=${id}`}>Явцыг харах</Link></span></div></li>
            <li><span className="n">3</span><div><strong>Facebook группт тавих</strong><span>Зар тавьдаг группууддаа өөрийн Facebook-ээс тавина. Зураг, текст нь бэлэн.</span></div></li>
          </ol>
          <p className="warn-line"><Icon name="alert" size={16} /> «Гараар пост» хэсгээс дахин пост хийх хэрэггүй. Нэг зар хоёр удаа гарна.</p>
          <div className="saved-actions">
            <Link href={`/dashboard/listings/${id}/share`} className="btn primary"><Icon name="share" /> Одоо группт тавих</Link>
            <Link href="/dashboard/listings/new" className="btn ghost"><Icon name="plus" /> Дахин шинэ зар оруулах</Link>
          </div>
        </>
      ) : (
        <>
          <h2><Icon name="check" size={22} /> Хадгалагдлаа{title ? `: ${title}` : ""}</h2>
          {people}
        </>
      )}
    </section>
  );
}
