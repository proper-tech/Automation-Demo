"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Group, Share } from "@/lib/sharing";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../../../Icon";
import GroupForm from "../../../groups/GroupForm";

type ListingInfo = { id: string; title: string; images: string[]; active: boolean; status: string };

const RECENT_MS = 7 * 86_400_000;
// "12/21": browsers often lack Mongolian month names, so keep it numeric.
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

// Copy the text, send the photos, then go group by group and paste each post's link as proof.
export default function ShareScreen({ listing, text }: { listing: ListingInfo; text: string }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/listings/${listing.id}/shares`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setGroups(data.groups);
      setShares(data.shares);
    }
    setLoading(false);
  }, [listing.id]);

  useEffect(() => {
    load();
  }, [load]);

  function flash(t: string) {
    setToast(t);
    setTimeout(() => setToast(""), 3000);
  }

  async function copyText(quiet = false) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      if (!quiet) flash("Текст хуулагдлаа. Facebook дээр бичих хэсэгт удаан дараад «Paste» гэнэ.");
      return true;
    } catch {
      window.prompt("Энэ текстийг хуулна уу:", text);
      return false;
    }
  }

  // Phones: the system share sheet sends the photos straight into the Facebook app.
  // Computers (no file sharing): the photos download, then the agent adds them in Facebook.
  async function sendPhotos() {
    setSending(true);
    await copyText(true);
    try {
      const files = await Promise.all(
        listing.images.map(async (name, i) => {
          const blob = await (await fetch(`/api/uploads/${name}`)).blob();
          const ext = name.split(".").pop() || "jpg";
          return new File([blob], `zar-${i + 1}.${ext}`, { type: blob.type || "image/jpeg" });
        }),
      );
      if (files.length && navigator.canShare?.({ files })) {
        await navigator.share({ files });
        flash("Текст хуулагдсан байгаа. Facebook дээр зурагнуудын дээр буулгаарай.");
      } else {
        for (const f of files) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(f);
          a.download = f.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
        flash(`${files.length} зураг татагдлаа, текст хуулагдсан. Facebook дээр зургаа нэмээд текстээ буулгана.`);
      }
    } catch (e) {
      // Closing the share sheet is not an error.
      if ((e as Error).name !== "AbortError") flash("Зураг илгээж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setSending(false);
    }
  }

  const lastShare = (g: Group) => shares.find((s) => s.groupId === g.id);
  const isRecent = (s?: Share) => !!s && Date.now() - new Date(s.sharedAt).getTime() < RECENT_MS;
  const doneCount = groups.filter((g) => isRecent(lastShare(g))).length;

  return (
    <div className="page simple share-page">
      <header className="page-head">
        <div>
          <Link href="/dashboard/listings" className="muted small">← Миний зарууд</Link>
          <h1>ФБ Группуудад хуваалцах</h1>
          <p className="muted">{listing.title}</p>
        </div>
      </header>

      {!listing.active && (
        <p className="note err-note">
          Энэ зар идэвхгүй байна. {listing.status === "draft" ? "Эхлээд «Нийтлэх» дарна уу." : "Зарагдсан зарыг хуваалцах шаардлагагүй."}
        </p>
      )}

      <section className="card share-step">
        <h2><span className="step-n">1</span> Зураг, текстээ бэлдэх</h2>
        <div className="share-photos">
          {listing.images.slice(0, 5).map((n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={n} src={`/api/uploads/${n}`} alt="" />
          ))}
          {listing.images.length > 5 && <span className="more">+{listing.images.length - 5}</span>}
        </div>
        <div className="share-buttons">
          <button className="big primary" onClick={sendPhotos} disabled={sending || listing.images.length === 0}>
            <Icon name="send" /> {sending ? "Бэлдэж байна…" : "Зураг, текст илгээх"}
          </button>
          <button className="big ghost" onClick={() => copyText()}>
            <Icon name={copied ? "check" : "copy"} /> {copied ? "Хуулсан" : "Зөвхөн текст хуулах"}
          </button>
        </div>
        <details className="posttext-wrap">
          <summary>Постын текстийг харах</summary>
          <pre className="posttext">{text}</pre>
        </details>
      </section>

      <section className="card share-step">
        <div className="card-head">
          <h2><span className="step-n">2</span> Групп бүрт нийтлээд холбоосоо буулгах</h2>
          {groups.length > 0 && <span className="share-count">{doneCount}/{groups.length}</span>}
        </div>
        <p className="muted small how">
          «Нээх» дарж группт ороод пост хийнэ. Пост гарсны дараа постын «...» цэснээс «Холбоос хуулах»-ыг дараад энд буулгана.
        </p>

        {loading ? (
          <p className="muted">Ачаалж байна…</p>
        ) : groups.length === 0 ? (
          <div className="group-empty">
            <p><strong>Танд хадгалсан групп алга.</strong> Зар тавьдаг группуудаа нэг удаа нэмчихвэл дараа нь эндээс шууд орно.</p>
            <GroupForm compact onAdded={(g) => setGroups((x) => [...x, g])} />
          </div>
        ) : (
          <ul className="group-rows">
            {groups.map((g) => (
              <GroupRow
                key={g.id}
                group={g}
                last={lastShare(g)}
                recent={isRecent(lastShare(g))}
                disabled={!listing.active}
                listingId={listing.id}
                onSaved={(s) => {
                  setShares((x) => [s, ...x]);
                  flash(`«${g.name}» группт хуваалцсан гэж бүртгэлээ.`);
                }}
                onUndo={async (s) => {
                  await fetch(`/api/listings/${listing.id}/shares?share=${s.id}`, { method: "DELETE" });
                  setShares((x) => x.filter((y) => y.id !== s.id));
                }}
              />
            ))}
          </ul>
        )}

        {groups.length > 0 &&
          (showAdd ? (
            <GroupForm compact onAdded={(g) => { setGroups((x) => [...x, g]); setShowAdd(false); }} />
          ) : (
            <div className="group-links">
              <button className="link" onClick={() => setShowAdd(true)}><Icon name="plus" size={14} /> Өөр групп нэмэх</button>
              <Link href="/dashboard/groups" className="link muted">Группуудаа засах</Link>
            </div>
          ))}
      </section>

      {toast && <p className="toast">{toast}</p>}
    </div>
  );
}

function GroupRow({
  group,
  last,
  recent,
  disabled,
  listingId,
  onSaved,
  onUndo,
}: {
  group: Group;
  last?: Share;
  recent: boolean;
  disabled: boolean;
  listingId: string;
  onSaved: (s: Share) => void;
  onUndo: (s: Share) => void;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [again, setAgain] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/listings/${listingId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: group.id, postUrl: link }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
      setLink("");
      setAgain(false);
      onSaved(data.share);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const showForm = !recent || again;

  return (
    <li className={recent ? "group-row done" : "group-row"}>
      <div className="group-top">
        <div className="group-name">
          <strong>{group.name}</strong>
          {last ? (
            <span className="small">
              <Icon name="check" size={13} /> Хуваалцсан {shortDate(last.sharedAt)} ·{" "}
              <a href={last.postUrl} target="_blank" rel="noreferrer">Пост</a>
              {recent && !again && (
                <>
                  {" · "}
                  <button className="link small" onClick={() => onUndo(last)}>Буцаах</button>
                </>
              )}
            </span>
          ) : (
            <span className="small muted">Хуваалцаагүй</span>
          )}
        </div>
        <a className="btn ghost sm" href={group.url} target="_blank" rel="noreferrer">
          <Icon name="link" size={14} /> Нээх
        </a>
      </div>
      {showForm ? (
        <form className="paste-row" onSubmit={save}>
          <input
            type="url"
            inputMode="url"
            placeholder="Постын холбоосоо буулгана уу"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            maxLength={LIMITS.link}
            disabled={disabled}
            aria-label={`${group.name}: постын холбоос`}
          />
          <button className="btn primary sm" disabled={disabled || busy || !link.trim()}>
            {busy ? "…" : "Хадгалах"}
          </button>
        </form>
      ) : (
        <button className="link small muted again" onClick={() => setAgain(true)}>Дахин хуваалцсан бол холбоос нэмэх</button>
      )}
      {err && <p className="field-err">{err}</p>}
    </li>
  );
}
