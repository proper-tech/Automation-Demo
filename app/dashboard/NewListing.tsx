"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Listing } from "@/lib/listings";
import { LIMITS } from "@/lib/limits";
import { PROPERTY_LABEL } from "@/lib/postText";
import { Icon } from "./Icon";
import { autoTitle, DISTRICTS, num, priceInWords } from "./listings/basics";
import { Photo } from "./ui";

const MAX_IMAGES = 10; // same as the server (lib/uploads.ts)

// The short way to put a listing up: photos and four answers. Everything else is in the full form.
export function NewListing({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ dealType: "sale" as Listing["dealType"], propertyType: "apartment" as Listing["propertyType"], rooms: "2", district: "", price: "" });
  const [images, setImages] = useState<string[]>([]);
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
        body: JSON.stringify({ ...f, rooms, currency: "MNT", title: autoTitle({ ...f, rooms }), status: "ready", images }),
      });
      onClose();
      router.push(`/dashboard/facebook?new=${listing.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy("");
    }
  }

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
            {f.propertyType !== "land" && chips("Хэдэн өрөө", ["1", "2", "3", "4", "5"].map((n) => [n, n] as const), f.rooms, (rooms) => set({ rooms }))}
            {chips("Дүүрэг", DISTRICTS.map((d) => [d, d] as const), f.district, (district) => set({ district }))}
            <label className="nl-field">
              <span>Үнэ, төгрөгөөр{f.dealType === "rent" ? ", сард" : ""}</span>
              <input type="text" inputMode="numeric" value={f.price} onChange={(e) => set({ price: e.target.value })} maxLength={LIMITS.price} placeholder={f.dealType === "rent" ? "Жишээ: 1500000" : "Жишээ: 350000000"} />
              {priceInWords(f.price, "MNT") && <strong className="nl-words">{priceInWords(f.price, "MNT")}</strong>}
            </label>
          </div>
        </div>
        {err && <p className="nl-err" role="alert">{err}</p>}
        <button type="button" className="pill go wide" onClick={publish} disabled={busy !== ""}>{busy === "save" ? "Нийтэлж байна…" : "Нийтлэх"}</button>
        <p className="nl-more">
          <Link href="/dashboard/listings/new" onClick={onClose}>Тайлбар, талбай, хаягтай дэлгэрэнгүй оруулах</Link>
        </p>
      </section>
    </div>
  );
}
