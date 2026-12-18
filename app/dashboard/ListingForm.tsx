"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Listing } from "@/lib/listings";
import { buildPostText, DEAL_LABEL, PROPERTY_LABEL, STATUS_LABEL } from "@/lib/postText";

const MAX_IMAGES = 10;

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
  features: string;
  agentName: string;
  agentPhone: string;
  status: Listing["status"];
};

const AGENT_KEY = "agent.profile";
const s = (n: number | null) => (n === null ? "" : String(n));
const n = (v: string) => {
  const x = Number(v.replace(/[\s,']/g, ""));
  return v.trim() && Number.isFinite(x) ? x : null;
};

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
    features: (l?.features ?? []).join(", "),
    agentName: l?.agentName ?? "",
    agentPhone: l?.agentPhone ?? "",
    status: l?.status ?? "draft",
  };
}

export default function ListingForm({ listing }: { listing?: Listing }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(() => toForm(listing));
  const [kept, setKept] = useState<string[]>(listing?.images ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  // New listings start with the agent's name and phone from last time.
  useEffect(() => {
    if (listing) return;
    try {
      const saved = JSON.parse(localStorage.getItem(AGENT_KEY) || "null");
      if (saved) setF((x) => ({ ...x, agentName: saved.agentName ?? "", agentPhone: saved.agentPhone ?? "" }));
    } catch {
      /* ignore */
    }
  }, [listing]);

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const postText = buildPostText({
    ...f,
    price: n(f.price),
    areaSqm: n(f.areaSqm),
    rooms: n(f.rooms),
    bathrooms: n(f.bathrooms),
    yearBuilt: n(f.yearBuilt),
    features: f.features.split(/[,\n]/).map((x) => x.trim()).filter(Boolean),
  });

  const set =
    (k: keyof Form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setF((x) => ({ ...x, [k]: e.target.value }));

  function addFiles(list: FileList | null) {
    if (!list) return;
    const imgs = Array.from(list).filter((x) => x.type.startsWith("image/"));
    setFiles((prev) => [...prev, ...imgs].slice(0, MAX_IMAGES - kept.length));
  }

  async function save(nextStatus?: Listing["status"]) {
    if (!f.title.trim()) {
      setErr("Гарчиг оруулна уу");
      return;
    }
    setSaving(true);
    setErr("");
    try {
      const fd = new FormData();
      Object.entries({ ...f, status: nextStatus ?? f.status }).forEach(([k, v]) => fd.append(k, v));
      if (listing) fd.append("keepImages", JSON.stringify(kept));
      files.forEach((file) => fd.append("images", file));
      const res = await fetch(listing ? `/api/listings/${listing.id}` : "/api/listings", {
        method: listing ? "PATCH" : "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
      try {
        localStorage.setItem(AGENT_KEY, JSON.stringify({ agentName: f.agentName, agentPhone: f.agentPhone }));
      } catch {
        /* ignore */
      }
      router.push("/dashboard");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setSaving(false);
    }
  }

  const total = kept.length + files.length;

  return (
    <main className="wrap wide">
      <header className="top">
        <Link href="/dashboard" className="muted small">
          ← Самбар руу буцах
        </Link>
        <h1>{listing ? "Зар засах" : "Шинэ зар"}</h1>
      </header>

      <div className="formgrid">
        <div>
          <section className="card">
            <h2>Үндсэн мэдээлэл</h2>
            <label className="field">
              Гарчиг *
              <input type="text" value={f.title} onChange={set("title")} placeholder="Жишээ: Зайсанд 3 өрөө байр" />
            </label>
            <div className="cols3">
              <label className="field">
                Гүйлгээ
                <select value={f.dealType} onChange={set("dealType")}>
                  {Object.entries(DEAL_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Төрөл
                <select value={f.propertyType} onChange={set("propertyType")}>
                  {Object.entries(PROPERTY_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Төлөв
                <select value={f.status} onChange={set("status")}>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="cols3">
              <label className="field span2">
                Үнэ{f.dealType === "rent" ? " (сарын)" : ""}
                <input type="text" inputMode="numeric" value={f.price} onChange={set("price")} placeholder="350000000" />
              </label>
              <label className="field">
                Валют
                <select value={f.currency} onChange={set("currency")}>
                  <option value="MNT">₮ MNT</option>
                  <option value="USD">$ USD</option>
                </select>
              </label>
            </div>
          </section>

          <section className="card">
            <h2>Байршил ба үзүүлэлт</h2>
            <div className="cols2">
              <label className="field">
                Дүүрэг
                <input type="text" value={f.district} onChange={set("district")} placeholder="Хан-Уул" />
              </label>
              <label className="field">
                Хаяг
                <input type="text" value={f.address} onChange={set("address")} placeholder="15-р хороо, Зайсан" />
              </label>
            </div>
            <div className="cols3">
              <label className="field">
                Талбай (м²)
                <input type="text" inputMode="decimal" value={f.areaSqm} onChange={set("areaSqm")} />
              </label>
              <label className="field">
                Өрөө
                <input type="text" inputMode="numeric" value={f.rooms} onChange={set("rooms")} />
              </label>
              <label className="field">
                Угаалгын өрөө
                <input type="text" inputMode="numeric" value={f.bathrooms} onChange={set("bathrooms")} />
              </label>
              <label className="field">
                Давхар
                <input type="text" value={f.floor} onChange={set("floor")} placeholder="8/16" />
              </label>
              <label className="field">
                Ашиглалтад орсон он
                <input type="text" inputMode="numeric" value={f.yearBuilt} onChange={set("yearBuilt")} />
              </label>
            </div>
            <label className="field">
              Онцлог (таслалаар тусгаарлана)
              <input
                type="text"
                value={f.features}
                onChange={set("features")}
                placeholder="Дулаан гараж, Тавилгатай, Сургууль ойр"
              />
            </label>
            <label className="field">
              Тайлбар
              <textarea rows={5} value={f.description} onChange={set("description")} />
            </label>
          </section>

          <section className="card">
            <h2>
              Зураг <span className="count">{total}/{MAX_IMAGES}</span>
            </h2>
            <div className="thumbs">
              {kept.map((name) => (
                <div className="thumb" key={name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/uploads/${name}`} alt="" />
                  <button type="button" onClick={() => setKept((k) => k.filter((x) => x !== name))}>
                    ×
                  </button>
                </div>
              ))}
              {previews.map((src, i) => (
                <div className="thumb" key={src}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                  <button type="button" onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}>
                    ×
                  </button>
                </div>
              ))}
            </div>
            {total < MAX_IMAGES && (
              <div
                className="drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(e.dataTransfer.files);
                }}
              >
                <label>
                  Зураг сонгох эсвэл энд чирж оруулах
                  <input type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
                </label>
              </div>
            )}
          </section>

          <section className="card">
            <h2>Агент</h2>
            <div className="cols2">
              <label className="field">
                Нэр
                <input type="text" value={f.agentName} onChange={set("agentName")} />
              </label>
              <label className="field">
                Утас
                <input type="text" inputMode="tel" value={f.agentPhone} onChange={set("agentPhone")} />
              </label>
            </div>
          </section>
        </div>

        <aside className="preview">
          <section className="card sticky">
            <h2>Facebook постын урьдчилсан харагдац</h2>
            <pre className="posttext">{postText}</pre>
            <p className="muted small">Энэ текстийг таны оруулсан мэдээллээс автоматаар үүсгэнэ.</p>
            {err && <p className="err">{err}</p>}
            <div className="row">
              {f.status === "draft" ? (
                <>
                  <button className="ghost" disabled={saving} onClick={() => save()}>
                    Ноорог хадгалах
                  </button>
                  <button className="primary" disabled={saving} onClick={() => save("ready")}>
                    {saving ? "Хадгалж байна…" : "Хадгалаад бэлэн болгох"}
                  </button>
                </>
              ) : (
                <button className="primary" disabled={saving} onClick={() => save()}>
                  {saving ? "Хадгалж байна…" : "Хадгалах"}
                </button>
              )}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
