"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Filled } from "@/lib/ai";
import type { Listing } from "@/lib/listings";
import { LIMITS } from "@/lib/limits";
import { PROPERTY_LABEL } from "@/lib/postText";
import { Icon } from "./Icon";
import { autoTitle, DISTRICTS, filledWords, num, priceInWords } from "./listings/basics";
import { FillFromWords } from "./listings/FillFromWords";
import { Photo } from "./ui";

const MAX_IMAGES = 10; // same as the server (lib/uploads.ts)

// The short way to put a listing up: photos and four answers. Everything else is in the full form.
export function NewListing({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ dealType: "sale" as Listing["dealType"], propertyType: "apartment" as Listing["propertyType"], rooms: "2", district: "", price: "" });
  const [images, setImages] = useState<string[]>([]);
  // Said or pasted, but without a field in this window: area, address, floor… Saved with the listing.
  const [extra, setExtra] = useState<Filled>({});
  const [filling, setFilling] = useState(false);
  const [filled, setFilled] = useState<{ words: string; f: typeof f; extra: Filled } | null>(null); // what was there before, to take it back
  const [ai, setAi] = useState<{ cost: number | null; own: string }>({ cost: null, own: "" });
  const [busy, setBusy] = useState<"" | "upload" | "save">("");
  const [err, setErr] = useState("");
  const box = useRef<HTMLElement>(null);
  const set = (x: Partial<typeof f>) => { setErr(""); setF((old) => ({ ...old, ...x })); };

  // Keyboard focus moves into the window, stays there, and goes back to the button afterwards.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input")];
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge || (e.shiftKey && document.activeElement === box.current)) {
        e.preventDefault();
        (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); before?.focus(); };
  }, []);

  function openFill() {
    setFilling(true);
    fetch("/api/usage").then((r) => r.json()).then((u) => setAi({ cost: u.prices?.fill ?? null, own: u.ownAi ?? "" })).catch(() => undefined);
  }

  // Fields the AI found nothing for keep what the agent chose.
  function applyFilled(x: Filled) {
    const { dealType, propertyType, rooms, district, price, ...more } = x;
    setErr("");
    setFilled({ words: filledWords(x), f, extra });
    setF((old) => ({
      dealType: dealType ?? old.dealType, propertyType: propertyType ?? old.propertyType, rooms: rooms ? String(rooms) : old.rooms,
      district: district ?? old.district, price: price ? String(price) : old.price,
    }));
    setExtra((old) => ({ ...old, ...more }));
    setFilling(false);
  }

  async function send(url: string, init: RequestInit) {
    const r = await fetch(url, { method: "POST", ...init }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok) throw new Error(d?.error || "Болсонгүй. Интернэтээ шалгаад дахин дарна уу.");
    return d;
  }

  async function upload(list: FileList | null) {
    const files = [...(list ?? [])].filter((x) => x.type.startsWith("image/")).slice(0, MAX_IMAGES - images.length);
    if (!files.length) return;
    setBusy("upload");
    setErr("");
    try {
      const fd = new FormData();
      files.forEach((x) => fd.append("images", x));
      const { names } = await send("/api/uploads", { body: fd });
      setImages((old) => [...old, ...names].slice(0, MAX_IMAGES));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy("");
  }

  async function publish() {
    if (!f.district) return setErr("Дүүргээ сонгоно уу.");
    if (!num(f.price)) return setErr("Үнээ бичнэ үү.");
    setBusy("save");
    setErr("");
    try {
      const rooms = f.propertyType === "land" ? "" : f.rooms;
      const { listing } = await send("/api/listings", {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...extra, ...f, rooms, currency, title: autoTitle({ ...f, rooms }), status: "ready", images }),
      });
      onClose();
      router.push(`/dashboard/facebook?new=${listing.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy("");
    }
  }

  const currency = extra.currency ?? "MNT";
  const roomChoices = [...new Set(["1", "2", "3", "4", "5", f.rooms])];
  const chips = <T extends string>(label: string, options: readonly (readonly [T, string])[], value: T, pick: (v: T) => void) => (
    <fieldset className="nl-field">
      <legend>{label}</legend>
      <div className="nl-chips">
        {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => pick(v)}>{text}</button>)}
      </div>
    </fieldset>
  );

  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <section className="nl" role="dialog" aria-modal="true" aria-label="Шинэ зар" ref={box} tabIndex={-1}>
        <header>
          <h2>Шинэ зар</h2>
          <button type="button" className="round" onClick={onClose} aria-label="Хаах" disabled={busy !== ""}><Icon name="close" size={24} /></button>
        </header>
        {filling ? <FillFromWords cost={ai.cost} ownAi={ai.own} disabled={busy !== ""} onFilled={applyFilled} /> : (
          <button type="button" className="pill soft nl-say" onClick={openFill} disabled={busy !== ""}><Icon name="mic" size={22} /> Ярьж эсвэл хуулж бөглөх</button>
        )}
        {filled && (
          <p className="nl-filled" role="status">
            Бөглөлөө: {filled.words}. Зөв эсэхийг доор шалгаарай.{" "}
            <button type="button" className="link" onClick={() => { setF(filled.f); setExtra(filled.extra); setFilled(null); }}>Буцаах</button>
          </p>
        )}
        <div className="nl-cols">
          <div className="nl-photos">
            {images.length > 0 && (
              <div className="nl-shots">
                {images.map((n) => (
                  <span key={n}>
                    <Photo name={n} />
                    <button type="button" onClick={() => setImages((x) => x.filter((y) => y !== n))} aria-label="Зургийг хасах"><Icon name="close" size={18} /></button>
                  </span>
                ))}
              </div>
            )}
            {images.length < MAX_IMAGES && (
              <label className="nl-add">
                <Icon name="camera" size={34} />
                <strong>{busy === "upload" ? "Оруулж байна…" : images.length ? "Дахин зураг нэмэх" : "Зураг нэмэх"}</strong>
                {!images.length && <span>Зурагтай пост илүү олон хүнд харагддаг</span>}
                <input type="file" accept="image/*" multiple disabled={busy !== ""} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
              </label>
            )}
          </div>
          <div className="nl-form">
            {chips("Юу хийх вэ?", [["sale", "Зарах"], ["rent", "Түрээслүүлэх"]] as const, f.dealType, (dealType) => set({ dealType }))}
            {chips("Төрөл", Object.entries(PROPERTY_LABEL) as [Listing["propertyType"], string][], f.propertyType, (propertyType) => set({ propertyType }))}
            {f.propertyType !== "land" && chips("Хэдэн өрөө", roomChoices.map((n) => [n, n] as const), f.rooms, (rooms) => set({ rooms }))}
            {chips("Дүүрэг", DISTRICTS.map((d) => [d, d] as const), f.district, (district) => set({ district }))}
            <label className="nl-field">
              <span>Үнэ, {currency === "USD" ? "доллароор" : "төгрөгөөр"}{f.dealType === "rent" ? ", сард" : ""}</span>
              <input type="text" inputMode="numeric" value={f.price} onChange={(e) => set({ price: e.target.value })} maxLength={LIMITS.price} placeholder={f.dealType === "rent" ? "Жишээ: 1500000" : "Жишээ: 350000000"} />
              {priceInWords(f.price, currency) && <strong className="nl-words">{priceInWords(f.price, currency)}</strong>}
            </label>
          </div>
        </div>
        <div className="nl-foot">
        {err && <p className="nl-err" role="alert">{err}</p>}
        <button type="button" className="pill go wide" onClick={publish} disabled={busy !== ""}>{busy === "save" ? "Нийтэлж байна…" : "Нийтлэх"}</button>
        <p className="nl-more">
          <Link href="/dashboard/listings/new" onClick={onClose}>Тайлбар, талбай, хаягтай дэлгэрэнгүй оруулах</Link>
        </p>
        </div>
      </section>
    </div>
  );
}
