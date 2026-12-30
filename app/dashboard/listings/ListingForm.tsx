"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Listing } from "@/lib/listings";
import { buildPostText, DEAL_LABEL, formatPrice, PROPERTY_LABEL, STATUS_LABEL } from "@/lib/postText";
import { useAgent } from "../AgentContext";
import { autoTitle, DISTRICTS, filledWords, num, priceInWords } from "./basics";
import type { Filled } from "@/lib/ai";
import { FillFromWords } from "./FillFromWords";
import { useSpeech } from "./useSpeech";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../Icon";
import { Select } from "../../components/Select";
import { AnimatePresence, motion } from "motion/react";

const MAX_IMAGES = 10;
const DRAFT_KEY = "listing.newDraft";

const COMMON_FEATURES = [
  "Тавилгатай", "Шинэ засвартай", "Дулаан гараж", "Зогсоолтой", "Тагттай", "Лифттэй",
  "Хамгаалалттай", "Сургууль ойр", "Цэцэрлэг ойр", "Дэлгүүр ойр", "Нарны гэрэлтэй", "Гэрчилгээтэй",
];
const STEPS = ["Зураг", "Үндсэн мэдээлэл", "Тайлбар", "Шалгаад нийтлэх"];

type Form = {
  title: string;
  dealType: Listing["dealType"];
  propertyType: Listing["propertyType"];
  price: string;
  currency: string;
  district: string;
  address: string;
  areaSqm: string;
  rooms: string;
  bathrooms: string;
  floor: string;
  yearBuilt: string;
  description: string;
  features: string[];
  agentName: string;
  agentPhone: string;
  status: Listing["status"];
};

const s = (n: number | null) => (n === null ? "" : String(n));
function toForm(l?: Listing): Form {
  return {
    title: l?.title ?? "",
    dealType: l?.dealType ?? "sale",
    propertyType: l?.propertyType ?? "apartment",
    price: s(l?.price ?? null),
    currency: l?.currency ?? "MNT",
    district: l?.district ?? "",
    address: l?.address ?? "",
    areaSqm: s(l?.areaSqm ?? null),
    rooms: s(l?.rooms ?? null),
    bathrooms: s(l?.bathrooms ?? null),
    floor: l?.floor ?? "",
    yearBuilt: s(l?.yearBuilt ?? null),
    description: l?.description ?? "",
    features: l?.features ?? [],
    agentName: l?.agentName ?? "",
    agentPhone: l?.agentPhone ?? "",
    status: l?.status ?? "draft",
  };
}

export default function ListingForm({ listing }: { listing?: Listing }) {
  const router = useRouter();
  const agent = useAgent();
  const [step, setStepRaw] = useState(0);
  // +1 when moving forward, -1 when going back: the next step slides in from that side.
  const [dir, setDir] = useState(1);
  const setStep = (next: number) => {
    setDir(next >= step ? 1 : -1);
    setStepRaw(next);
  };
  const [f, setF] = useState<Form>(() => toForm(listing));
  const [images, setImages] = useState<string[]>(listing?.images ?? []);
  // enhanced photo name → original, so the agent can undo an enhancement
  const [originals, setOriginals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"" | "upload" | "enhance" | "ai" | "save">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [aiCost, setAiCost] = useState<number | null>(null);
  const [fillCost, setFillCost] = useState<number | null>(null);
  const [beforeFill, setBeforeFill] = useState<Form | null>(null); // to take the AI's filling back
  const [ownAi, setOwnAi] = useState(""); // the agent's own AI answers: no credits
  const restored = useRef(false);
  const speech = useSpeech((text) => setF((x) => ({ ...x, description: (x.description ? x.description + " " : "") + text })));

  // New listing: restore an unfinished draft.
  useEffect(() => {
    if (listing || restored.current) return;
    restored.current = true;
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (draft?.f) {
        setF(draft.f);
        setImages(draft.images ?? []);
        setMsg({ ok: true, text: "Өмнө нь эхлүүлсэн зараа үргэлжлүүлж байна." });
      }
    } catch {
      /* ignore */
    }
  }, [listing]);

  // Autosave the new listing so nothing is lost if the page is closed.
  useEffect(() => {
    if (listing || !restored.current) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ f, images }));
    } catch {
      /* ignore */
    }
  }, [f, images, listing]);

  useEffect(() => {
    fetch("/api/usage")
      .then((r) => r.json())
      .then((u) => {
        setAiCost(u.prices?.describe ?? null);
        setFillCost(u.prices?.fill ?? null);
        setOwnAi(u.ownAi ?? "");
      })
      .catch(() => undefined);
  }, []);

  const set =
    (k: keyof Form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF((x) => ({ ...x, [k]: e.target.value }));
  const pick = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggleFeature = (feat: string) =>
    setF((x) => ({
      ...x,
      features: x.features.includes(feat) ? x.features.filter((y) => y !== feat) : [...x.features, feat],
    }));
  const bump = (k: "rooms" | "bathrooms", d: number) =>
    setF((x) => ({ ...x, [k]: String(Math.max(0, (num(x[k]) ?? 0) + d)) }));

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list).filter((x) => x.type.startsWith("image/")).slice(0, MAX_IMAGES - images.length);
    if (!files.length) return;
    setBusy("upload");
    setMsg(null);
    try {
      const fd = new FormData();
      files.forEach((file) => fd.append("images", file));
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setImages((prev) => [...prev, ...data.names].slice(0, MAX_IMAGES));
    } catch (e) {
      setMsg({ ok: false, text: `Зураг оруулж чадсангүй: ${(e as Error).message}` });
    } finally {
      setBusy("");
    }
  }

  async function enhance(names: string[]) {
    const todo = names.filter((n) => !originals[n]);
    if (!todo.length) return;
    setBusy("enhance");
    setMsg(null);
    try {
      const res = await fetch("/api/ai/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: todo, listingId: listing?.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const map: Record<string, string> = {};
      data.images.forEach((x: { from: string; to: string }) => (map[x.from] = x.to));
      setImages((prev) => prev.map((n) => map[n] ?? n));
      setOriginals((o) => {
        const next = { ...o };
        Object.entries(map).forEach(([from, to]) => (next[to] = from));
        return next;
      });
      setMsg({ ok: true, text: `${todo.length} зураг гэрэлтэж, тодорлоо. Таалагдахгүй бол «Буцаах» дарна уу.` });
    } catch (e) {
      setMsg({ ok: false, text: `Зураг сайжруулж чадсангүй: ${(e as Error).message}` });
    } finally {
      setBusy("");
    }
  }

  function undoEnhance(name: string) {
    const orig = originals[name];
    if (!orig) return;
    setImages((prev) => prev.map((n) => (n === name ? orig : n)));
    setOriginals((o) => {
      const next = { ...o };
      delete next[name];
      return next;
    });
  }

  const makeCover = (name: string) => setImages((prev) => [name, ...prev.filter((n) => n !== name)]);
  const removeImage = (name: string) => setImages((prev) => prev.filter((n) => n !== name));

  // Puts what the AI found into the form. Fields it found nothing for keep what the agent wrote.
  function applyFilled(x: Filled) {
    setBeforeFill(f);
    const t = (v: number | undefined) => (v === undefined ? undefined : String(v));
    const found = {
      dealType: x.dealType, propertyType: x.propertyType, price: t(x.price), currency: x.currency, district: x.district, address: x.address,
      areaSqm: t(x.areaSqm), rooms: t(x.rooms), bathrooms: t(x.bathrooms), floor: x.floor, yearBuilt: t(x.yearBuilt),
    };
    setF((old) => ({
      ...old,
      ...(Object.fromEntries(Object.entries(found).filter(([, v]) => v !== undefined)) as Partial<Form>),
      features: Array.from(new Set([...old.features, ...(x.features ?? [])])),
    }));
    if (x.address || x.floor || x.yearBuilt || x.bathrooms) setShowMore(true);
    setMsg({ ok: true, text: `Бөглөлөө: ${filledWords(x)}. Зөв эсэхийг доор шалгаарай.` });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function aiWrite() {
    setBusy("ai");
    setMsg(null);
    try {
      const res = await fetch("/api/ai/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, features: f.features, images, listingId: listing?.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setF((x) => ({
        ...x,
        title: x.title.trim() ? x.title : data.draft.title,
        description: data.draft.description,
        features: Array.from(new Set([...x.features, ...data.draft.features])),
      }));
      setMsg({
        ok: true,
        text: data.cacheHit
          ? "Тайлбар бэлэн боллоо (өмнө бичсэнийг дахин ашигласан тул кредит зарцуулаагүй). Доор уншаад засах боломжтой."
          : `Тайлбар бэлэн боллоо${data.ownKey ? "" : ` (${data.credits} кредит)`}. Доор уншаад хүссэнээрээ засаарай.`,
      });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy("");
    }
  }

  const missing = [
    images.length === 0 && "Зураг алга",
    num(f.price) === null && "Үнэ оруулаагүй",
    !f.district && "Дүүрэг оруулаагүй",
    !agent?.phone && "Таны утасны дугаар профайлд алга (Тохиргоо хэсэгт нэмнэ үү)",
  ].filter(Boolean) as string[];

  // "publish": a draft becomes "ready", which puts it in the queue for the agent's Facebook Page (lib/autopost.ts).
  // "draft": keep it unpublished. "keep": save edits without touching the status.
  // Agents never post by hand from here: that used to cause double posts next to the automation.
  async function save(mode: "publish" | "draft" | "keep") {
    setBusy("save");
    setMsg(null);
    const nextStatus: Listing["status"] =
      mode === "publish" && f.status === "draft" ? "ready" : mode === "draft" ? "draft" : f.status;
    try {
      const body = {
        ...f,
        title: f.title.trim() || autoTitle(f) || "Шинэ зар",
        status: nextStatus,
        images,
      };
      const res = await fetch(listing ? `/api/listings/${listing.id}` : "/api/listings", {
        method: listing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
      try {
        if (!listing) localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      const id = data.listing.id;
      router.push(
        nextStatus === "ready" && f.status === "draft"
          ? `/dashboard/listings?sent=${id}`
          : `/dashboard/listings?saved=${id}`,
      );
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      setBusy("");
    }
  }

  function startOver() {
    if (!window.confirm("Энэ зарыг цэвэрлээд шинээр эхлэх үү?")) return;
    localStorage.removeItem(DRAFT_KEY);
    setF(toForm());
    setImages([]);
    setOriginals({});
    setStep(0);
    setMsg(null);
  }

  const postPreview = buildPostText({
    ...f,
    title: f.title.trim() || autoTitle(f),
    price: num(f.price),
    areaSqm: num(f.areaSqm),
    rooms: num(f.rooms),
    bathrooms: num(f.bathrooms),
    yearBuilt: num(f.yearBuilt),
    agentName: agent?.name ?? f.agentName,
    agentPhone: agent?.phone ?? f.agentPhone,
  });

  return (
    <div className="page simple">
      <header className="page-head">
        <div>
          <Link href="/dashboard/listings" className="muted small">
            ← Миний зарууд
          </Link>
          <h1>{listing ? "Зар засах" : "Шинэ зар оруулах"}</h1>
        </div>
      </header>

      <ol className="steps">
        {STEPS.map((label, i) => (
          <li key={label} className={i === step ? "on" : ""}>
            <button className={i === step ? "on" : i < step ? "done" : ""} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} aria-label={`${i + 1}. ${label}`}>
              <span className="n">{i < step ? "✓" : i + 1}</span> <span className="step-label">{label}</span>
            </button>
          </li>
        ))}
      </ol>

      {msg && (
        <p className={msg.ok ? "note ok-note" : "note err-note"} role="status">
          {msg.text}{" "}
          {msg.ok && beforeFill && msg.text.startsWith("Бөглөлөө") && (
            <button className="link" onClick={() => { setF(beforeFill); setBeforeFill(null); setMsg(null); }}>Буцаах</button>
          )}
        </p>
      )}

      <div className="step-stage">
      <AnimatePresence mode="wait" initial={false} custom={dir}>
      <motion.div
        key={step}
        custom={dir}
        variants={{
          enter: (d: number) => ({ x: d * 48, opacity: 0 }),
          center: { x: 0, opacity: 1 },
          exit: (d: number) => ({ x: d * -48, opacity: 0 }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ x: { type: "spring", stiffness: 420, damping: 38 }, opacity: { duration: 0.15 } }}
      >
      {step === 0 && (
        <section className="card">
          <h2>1. Байрныхаа зургийг оруулна уу</h2>
          <p className="hint">
            Утсаараа авсан зургаа сонгоход болно. Эхний зураг нь Facebook дээр хамгийн түрүүнд харагдана.
          </p>
          {images.length < MAX_IMAGES && (
            <label
              className="bigdrop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                upload(e.dataTransfer.files);
              }}
            >
              <span className="bigicon"><Icon name="camera" size={30} /></span>
              <strong>{busy === "upload" ? "Оруулж байна…" : "Зураг нэмэх"}</strong>
              <span className="muted">дарж сонгох эсвэл энд чирж оруулах ({images.length}/{MAX_IMAGES})</span>
              <input type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
            </label>
          )}
          {images.length > 0 && (
            <>
              <div className="enhancebar">
                <button className="big" disabled={!!busy} onClick={() => enhance(images)}>
                  {busy === "enhance" ? "Сайжруулж байна…" : "Бүх зургийг гэрэлтүүлж тодруулах"}
                </button>
                <span className="free">Үнэгүй</span>
              </div>
              <ul className="photos">
                {images.map((name, i) => (
                  <li key={name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/uploads/${name}`} alt="" />
                    {i === 0 && <span className="cover-tag">Нүүр зураг</span>}
                    {originals[name] && <span className="enh-tag">Сайжруулсан</span>}
                    <div className="photo-actions">
                      {i > 0 && <button onClick={() => makeCover(name)}>Нүүр болгох</button>}
                      {originals[name] ? (
                        <button onClick={() => undoEnhance(name)}>Буцаах</button>
                      ) : (
                        <button disabled={!!busy} onClick={() => enhance([name])}>
                          Сайжруулах
                        </button>
                      )}
                      <button className="danger" onClick={() => removeImage(name)}>
                        Хасах
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {step === 1 && (
        <section className="card">
          <h2>2. Үндсэн мэдээлэл</h2>
          <FillFromWords cost={fillCost} ownAi={ownAi} disabled={!!busy} onFilled={applyFilled} />
          <p className="hint">Тохирохыг нь дарж сонгоно уу. Мэдэхгүй зүйлээ хоосон орхиж болно.</p>

          <div className="q">Юу хийх вэ?</div>
          <div className="choices two">
            {(Object.keys(DEAL_LABEL) as Listing["dealType"][]).map((k) => (
              <button key={k} className={f.dealType === k ? "choice on" : "choice"} onClick={() => pick("dealType", k)}>
                {DEAL_LABEL[k]}
              </button>
            ))}
          </div>

          <div className="q">Ямар үл хөдлөх хөрөнгө вэ?</div>
          <div className="choices">
            {(Object.keys(PROPERTY_LABEL) as Listing["propertyType"][]).map((k) => (
              <button key={k} className={f.propertyType === k ? "choice on" : "choice"} onClick={() => pick("propertyType", k)}>
                {PROPERTY_LABEL[k]}
              </button>
            ))}
          </div>

          <div className="q">Үнэ{f.dealType === "rent" ? " (сард)" : ""}</div>
          <div className="pricerow">
            <input
              type="text"
              inputMode="numeric"
              className="bigin"
              value={f.price}
              onChange={set("price")}
              maxLength={LIMITS.price}
              placeholder="Жишээ: 350000000"
            />
            <Select
              className="bigin cur"
              aria-label="Валют"
              value={f.currency}
              onChange={(v) => pick("currency", v)}
              options={[{ value: "MNT", label: "₮ төгрөг" }, { value: "USD", label: "$ доллар" }]}
            />
          </div>
          {priceInWords(f.price, f.currency) && (
            <p className="readback">
              = <strong>{priceInWords(f.price, f.currency)}</strong>
            </p>
          )}

          <div className="cols2">
            <label className="field">
              <span className="q">Дүүрэг</span>
              <input type="text" list="districts" className="bigin" value={f.district} onChange={set("district")} maxLength={LIMITS.district} placeholder="Сонгох эсвэл бичих" />
              <datalist id="districts">
                {DISTRICTS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span className="q">Талбай (м²)</span>
              <input type="text" inputMode="decimal" className="bigin" value={f.areaSqm} onChange={set("areaSqm")} maxLength={LIMITS.areaSqm} placeholder="Жишээ: 72" />
            </label>
          </div>

          {f.propertyType !== "land" && (
            <>
              <div className="q">Хэдэн өрөө вэ?</div>
              <div className="stepper">
                <button onClick={() => bump("rooms", -1)} aria-label="Хасах">−</button>
                <span>{f.rooms || "0"}</span>
                <button onClick={() => bump("rooms", 1)} aria-label="Нэмэх">+</button>
              </div>
            </>
          )}

          <div className="q">Онцлог (тохирохыг нь дарна уу)</div>
          <div className="chips">
            {Array.from(new Set([...COMMON_FEATURES, ...f.features])).map((feat) => (
              <button key={feat} className={f.features.includes(feat) ? "chip-btn on" : "chip-btn"} onClick={() => toggleFeature(feat)}>
                {f.features.includes(feat) ? "✓ " : ""}
                {feat}
              </button>
            ))}
          </div>

          <button className="link more" onClick={() => setShowMore((v) => !v)}>
            {showMore ? "▲ Нэмэлт мэдээллийг нуух" : "▼ Нэмэлт мэдээлэл (хаяг, давхар, он…)"}
          </button>
          {showMore && (
            <div className="cols2">
              <label className="field">
                <span className="q">Хаяг</span>
                <input type="text" className="bigin" value={f.address} onChange={set("address")} maxLength={LIMITS.address} placeholder="Хороо, байр" />
              </label>
              <label className="field">
                <span className="q">Давхар</span>
                <input type="text" className="bigin" value={f.floor} onChange={set("floor")} maxLength={LIMITS.floor} placeholder="Жишээ: 8/16" />
              </label>
              <label className="field">
                <span className="q">Ашиглалтад орсон он</span>
                <input type="text" inputMode="numeric" className="bigin" value={f.yearBuilt} onChange={set("yearBuilt")} maxLength={LIMITS.yearBuilt} />
              </label>
              {f.propertyType !== "land" && (
                <div className="field">
                  <span className="q">Угаалгын өрөө</span>
                  <div className="stepper">
                    <button onClick={() => bump("bathrooms", -1)} aria-label="Хасах">−</button>
                    <span>{f.bathrooms || "0"}</span>
                    <button onClick={() => bump("bathrooms", 1)} aria-label="Нэмэх">+</button>
                  </div>
                </div>
              )}
            </div>
          )}

        </section>
      )}

      {step === 2 && (
        <section className="card">
          <h2>3. Тайлбар</h2>
          <p className="hint">
            Бичих шаардлагагүй: доорх товчийг дарвал AI таны оруулсан мэдээлэл, зургаас тайлбар бичиж өгнө. Дараа
            нь хүссэнээрээ засаж болно.
          </p>
          <div className="aibar">
            <button className="big primary" disabled={!!busy} onClick={aiWrite}>
              {busy === "ai" ? "AI бичиж байна… (10–20 секунд)" : "AI-аар тайлбар бичүүлэх"}
            </button>
            {ownAi ? <span className="cost">Таны {ownAi}</span> : aiCost !== null && <span className="cost">≈{aiCost} кредит</span>}
          </div>

          <label className="field">
            <span className="q">Гарчиг</span>
            <input type="text" className="bigin" value={f.title} onChange={set("title")} maxLength={LIMITS.title} placeholder={autoTitle(f) || "Жишээ: Зайсанд 3 өрөө байр"} />
          </label>
          <label className="field">
            <span className="q">
              Тайлбар
              {speech.supported && (
                <button
                  type="button"
                  className={speech.listening ? "mic on" : "mic"}
                  onClick={speech.listening ? speech.stop : speech.start}
                >
                  <Icon name={speech.listening ? "stop" : "mic"} size={14} /> {speech.listening ? "Зогсоох" : "Ярьж оруулах"}
                </button>
              )}
            </span>
            <textarea rows={8} className="bigin" value={f.description} onChange={set("description")} maxLength={LIMITS.description} placeholder="Байрныхаа тухай өөрийнхөөрөө бичих эсвэл ярьж оруулах" />
          </label>
          {speech.listening && <p className="hint">Сонсож байна… ярьж дуусаад «Зогсоох» дарна уу.</p>}
          {speech.error && <p className="err">{speech.error}</p>}
        </section>
      )}

      {step === 3 && (
        <div className="formgrid">
          <section className="card">
            <h2>4. Шалгаад нийтлэх</h2>
            {missing.length > 0 ? (
              <div className="checklist">
                <p>
                  <strong>Дутуу зүйл байна</strong> (хадгалж болно, гэхдээ нэмбэл зар илүү сайн болно):
                </p>
                <ul>
                  {missing.map((m) => (
                    <li key={m}><Icon name="alert" size={14} /> {m}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="ok"><Icon name="check" size={16} /> Бүх гол мэдээлэл бүрэн байна.</p>
            )}
            <dl className="summary">
              <dt>Гарчиг</dt>
              <dd>{f.title.trim() || autoTitle(f) || "—"}</dd>
              <dt>Үнэ</dt>
              <dd>{formatPrice(num(f.price), f.currency) || "—"}</dd>
              <dt>Зураг</dt>
              <dd>{images.length}</dd>
              {listing && (
                <>
                  <dt>Төлөв</dt>
                  <dd>
                    <span className={`status s-${f.status}`}>{STATUS_LABEL[f.status]}</span>
                  </dd>
                </>
              )}
            </dl>
            {f.status === "draft" ? (
              <>
                <div className="publish-explain">
                  <strong>«Нийтлэх» дарахад юу болох вэ?</strong>
                  <ol>
                    <li>Таны зар хадгалагдана.</li>
                    <li>Систем таны Facebook хуудсанд <b>өөрөө</b> нийтэлнэ. Ихэвчлэн 1–2 минутын дотор.</li>
                    <li>Та өөр юу ч дарах шаардлагагүй. Гарсан эсэхийг «Миний зарууд» хэсгээс харна.</li>
                  </ol>
                </div>
                <div className="savebar">
                  <button className="big primary" disabled={!!busy} onClick={() => save("publish")}>
                    <Icon name="send" /> {busy === "save" ? "Хадгалж байна…" : "Нийтлэх"}
                  </button>
                  <button className="big ghost" disabled={!!busy} onClick={() => save("draft")}>
                    Ноорог болгож хадгалах
                  </button>
                </div>
                <p className="hint">Ноорог зар Facebook-т гарахгүй. Дараа нь үргэлжлүүлж болно.</p>
              </>
            ) : (
              <>
                {f.status !== "sold" && (
                  <p className="hint">
                    {f.status === "posted"
                      ? "Энэ зар Facebook-т гарсан. Энд хийсэн өөрчлөлт Facebook дээрх постыг солихгүй тул үнээ өөрчилбөл постоо Facebook дээр засна уу."
                      : "Энэ зар удахгүй автоматаар нийтлэгдэнэ. Дахин пост хийх хэрэггүй."}
                  </p>
                )}
                <div className="savebar">
                  <button className="big primary" disabled={!!busy} onClick={() => save("keep")}>
                    {busy === "save" ? "Хадгалж байна…" : "Өөрчлөлтөө хадгалах"}
                  </button>
                </div>
              </>
            )}
          </section>
          <aside className="card">
            <h2>Facebook дээр ингэж харагдана</h2>
            <div className="fbpreview">
              {images[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/uploads/${images[0]}`} alt="" />
              )}
              <pre className="posttext">{postPreview}</pre>
            </div>
          </aside>
        </div>
      )}

      </motion.div>
      </AnimatePresence>
      </div>

      <div className="wizardnav">
        {step > 0 ? (
          <button className="big ghost" onClick={() => setStep(step - 1)}>
            ← Өмнөх
          </button>
        ) : (
          <span />
        )}
        {!listing && (
          <button className="link muted" onClick={startOver}>
            Шинээр эхлэх
          </button>
        )}
        {step < STEPS.length - 1 && (
          <button className="big primary" onClick={() => setStep(step + 1)}>
            Дараах →
          </button>
        )}
      </div>
    </div>
  );
}
