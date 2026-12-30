"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Group, Share } from "@/lib/sharing";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../../../Icon";
import GroupForm from "../../../groups/GroupForm";

type ListingInfo = { id: string; title: string; images: string[]; active: boolean; status: string; pagePostUrl: string };

const RECENT_MS = 7 * 86_400_000;
// "12/21": browsers often lack Mongolian month names, so keep it numeric.
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

// Share the listing's Page post into each saved group, one after another.
// Facebook only lets the account owner post in a group, so each share is the agent's own click in Facebook;
// this screen opens the right post, keeps the place in the list, and records each share with one tap.
export default function ShareScreen({ listing, text }: { listing: ListingInfo; text: string }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagePost, setPagePost] = useState(listing.pagePostUrl);
  const [opened, setOpened] = useState<string>(""); // group whose share was just opened in a new tab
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

  const lastShare = (g: Group) => shares.find((s) => s.groupId === g.id);
  const isRecent = (s?: Share) => !!s && Date.now() - new Date(s.sharedAt).getTime() < RECENT_MS;
  const todo = groups.filter((g) => !isRecent(lastShare(g)));
  const doneCount = groups.length - todo.length;
  const next = todo[0];

  // The Page post when there is one; otherwise the group itself, where the agent posts photos and text.
  function open(g: Group) {
    window.open(pagePost || g.url, "_blank", "noopener");
    setOpened(g.id);
  }

  async function confirm(g: Group) {
    const res = await fetch(`/api/listings/${listing.id}/shares`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: g.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return flash(data.error || `Алдаа (${res.status})`);
    setShares((x) => [data.share, ...x.filter((s) => s.id !== data.share.id)]);
    setOpened("");
    flash(`«${g.name}» группт тавьсан гэж бүртгэлээ.`);
  }

  async function undo(s: Share) {
    await fetch(`/api/listings/${listing.id}/shares?share=${s.id}`, { method: "DELETE" });
    setShares((x) => x.filter((y) => y.id !== s.id));
  }

  return (
    <div className="page simple share-page">
      <header className="page-head">
        <div>
          <Link href="/dashboard/listings" className="muted small">← Миний зарууд</Link>
          <h1>Facebook группт тавих</h1>
          <p className="muted">{listing.title}</p>
        </div>
      </header>

      {listing.id.startsWith("demo-") && <p className="note warn-note">Энэ бол жишээ зар. Бодит Facebook группт бүү тавиарай.</p>}

      {!listing.active && (
        <p className="note err-note">
          Энэ зар идэвхгүй байна. {listing.status === "draft" ? "Эхлээд «Нийтлэх» дарна уу." : "Зарагдсан зарыг тавих шаардлагагүй."}
        </p>
      )}

      {listing.active && !pagePost && (
        <PagePostLink listingId={listing.id} status={listing.status} onSaved={setPagePost} />
      )}

      <section className="card share-step">
        <div className="card-head">
          <h2>{pagePost ? "Хуудсан дээрх постоо группт тавих" : "Группуудад нийтлэх"}</h2>
          {groups.length > 0 && <span className="share-count">{doneCount}/{groups.length}</span>}
        </div>
        {pagePost ? (
          <ol className="share-how">
            <li>«Тавих» дарахад Page дээрх пост шинэ цонхонд нээгдэнэ.</li>
            <li>Постын доорх <b>Share / Хуваалцах</b> → <b>Group / Бүлэг</b> → группээ сонгоод <b>Post</b> дарна.</li>
            <li>Энэ цонх руугаа буцаж ирээд <b>«Тавьчихлаа»</b> дарна. Дараагийн групп бэлэн болно.</li>
          </ol>
        ) : (
          <p className="muted small how">
            «Нээх» дарж группт ороод доорх зураг, текстээр пост хийнэ. Дараа нь энд буцаж ирээд «Тавьчихлаа» дарна.
          </p>
        )}

        {loading ? (
          <p className="muted">Ачаалж байна…</p>
        ) : groups.length === 0 ? (
          <div className="group-empty">
            <p><strong>Танд хадгалсан групп алга.</strong> Зар тавьдаг группуудаа нэг удаа нэмчихвэл дараа нь эндээс шууд орно.</p>
            <GroupForm compact onAdded={(g) => setGroups((x) => [...x, g])} />
          </div>
        ) : (
          <>
            {listing.active && next && !opened && (
              <button className="big primary share-next-btn" onClick={() => open(next)}>
                <Icon name="share" /> «{next.name}» группт {pagePost ? "тавих" : "нийтлэх"}
              </button>
            )}
            {listing.active && todo.length === 0 && (
              <p className="ok share-all-done"><Icon name="check" size={16} /> Бүх группт тавьсан байна.</p>
            )}
            <ul className="group-rows">
              {groups.map((g) => (
                <GroupRow
                  key={g.id}
                  group={g}
                  last={lastShare(g)}
                  recent={isRecent(lastShare(g))}
                  opened={opened === g.id}
                  disabled={!listing.active}
                  viaPage={!!pagePost}
                  listingId={listing.id}
                  onOpen={() => open(g)}
                  onConfirm={() => confirm(g)}
                  onCancel={() => setOpened("")}
                  onUndo={undo}
                  onLinked={(s) => setShares((x) => x.map((y) => (y.id === s.id ? s : y)))}
                />
              ))}
            </ul>
          </>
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

      <PhotosAndText listing={listing} text={text} open={!pagePost} flash={flash} />

      {toast && <p className="toast">{toast}</p>}
    </div>
  );
}

// Shown until the Page post's link is known. The posting automation normally fills it in by itself.
function PagePostLink({ listingId, status, onSaved }: { listingId: string; status: string; onSaved: (url: string) => void }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/listings/${listingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pagePostUrl: link }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.listing?.pagePostUrl) onSaved(data.listing.pagePostUrl);
    else setErr("Facebook Page дээрх постын холбоосыг буулгана уу (facebook.com/...)");
  }

  return (
    <section className="card page-post-card">
      <p>
        {status === "ready"
          ? "Зар Page дээр гармагц постын холбоос энд өөрөө орж ирнэ. Тэр үед группуудад нэг товчоор тавина."
          : "Page дээрх постын холбоос алга. Нэг удаа буулгачихвал группуудад нэг товчоор тавина."}
      </p>
      <form className="paste-row" onSubmit={save}>
        <input type="url" inputMode="url" placeholder="Page дээрх постын холбоос" value={link} onChange={(e) => setLink(e.target.value)} maxLength={LIMITS.link} aria-label="Page дээрх постын холбоос" />
        <button className="btn primary sm" disabled={busy || !link.trim()}>{busy ? "…" : "Хадгалах"}</button>
      </form>
      {err && <p className="field-err">{err}</p>}
    </section>
  );
}

// Fallback for groups that don't allow shared Page posts: the agent posts the photos and text themselves.
function PhotosAndText({ listing, text, open, flash }: { listing: ListingInfo; text: string; open: boolean; flash: (t: string) => void }) {
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);

  async function copyText(quiet = false) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      if (!quiet) flash("Текст хуулагдлаа. Facebook дээр бичих хэсэгт Ctrl+V дарж буулгана.");
    } catch {
      window.prompt("Энэ текстийг хуулна уу:", text);
    }
  }

  // Phones get the system share sheet; computers download the photos to add in Facebook.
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
      if (files.length && navigator.canShare?.({ files }) && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ files });
      } else {
        for (const f of files) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(f);
          a.download = f.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
      }
      flash(`${files.length} зураг бэлэн, текст хуулагдсан. Facebook дээр зургаа нэмээд текстээ буулгана.`);
    } catch (e) {
      if ((e as Error).name !== "AbortError") flash("Зураг татаж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setSending(false);
    }
  }

  return (
    <details className="card share-step fallback" open={open}>
      <summary>
        <h2>Зураг, текст</h2>
        <span className="muted small">Page-ийн пост хуваалцахыг зөвшөөрдөггүй группт өөрөө нийтлэхэд</span>
      </summary>
      <div className="share-photos">
        {listing.images.slice(0, 6).map((n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={n} src={`/api/uploads/${n}`} alt="" />
        ))}
        {listing.images.length > 6 && <span className="more">+{listing.images.length - 6}</span>}
      </div>
      <div className="share-buttons">
        <button className="btn primary" onClick={sendPhotos} disabled={sending || listing.images.length === 0}>
          <Icon name="download" /> {sending ? "Бэлдэж байна…" : "Зураг татах, текст хуулах"}
        </button>
        <button className="btn ghost" onClick={() => copyText()}>
          <Icon name={copied ? "check" : "copy"} /> {copied ? "Хуулсан" : "Зөвхөн текст хуулах"}
        </button>
      </div>
      <pre className="posttext">{text}</pre>
    </details>
  );
}

function GroupRow({
  group,
  last,
  recent,
  opened,
  disabled,
  viaPage,
  listingId,
  onOpen,
  onConfirm,
  onCancel,
  onUndo,
  onLinked,
}: {
  group: Group;
  last?: Share;
  recent: boolean;
  opened: boolean;
  disabled: boolean;
  viaPage: boolean;
  listingId: string;
  onOpen: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onUndo: (s: Share) => void;
  onLinked: (s: Share) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function saveLink(e: React.FormEvent) {
    e.preventDefault();
    if (!last) return;
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/listings/${listingId}/shares?share=${last.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postUrl: link }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(data.error || `Алдаа (${res.status})`);
    setAdding(false);
    setLink("");
    onLinked(data.share);
  }

  return (
    <li className={opened ? "group-row opened" : recent ? "group-row done" : "group-row"}>
      <div className="group-top">
        <div className="group-name">
          <strong>{group.name}</strong>
          {last ? (
            <span className="small">
              <Icon name="check" size={13} /> Тавьсан {shortDate(last.sharedAt)}
              {last.postUrl && <> · <a href={last.postUrl} target="_blank" rel="noreferrer">Пост</a></>}
              {recent && (
                <>
                  {" · "}
                  <button className="link small" onClick={() => onUndo(last)}>Буцаах</button>
                </>
              )}
            </span>
          ) : (
            <span className="small muted">Тавиагүй</span>
          )}
        </div>
        <div className="group-actions">
          {viaPage && (
            <a className="btn ghost sm" href={group.url} target="_blank" rel="noreferrer" title="Группийг нээх" aria-label="Группийг нээх">
              <Icon name="link" size={14} />
            </a>
          )}
          {!opened && (
            <button className={recent ? "btn ghost sm" : "btn primary sm"} onClick={onOpen} disabled={disabled}>
              <Icon name="share" size={14} /> {recent ? "Дахин" : viaPage ? "Тавих" : "Нээх"}
            </button>
          )}
        </div>
      </div>

      {opened && (
        <div className="confirm-row" role="status">
          <span>«{group.name}» группт тавьсан уу?</span>
          <button className="btn primary sm" onClick={onConfirm}><Icon name="check" size={14} /> Тавьчихлаа</button>
          <button className="btn ghost sm" onClick={onOpen}>Дахин нээх</button>
          <button className="link small muted" onClick={onCancel}>Болих</button>
        </div>
      )}

      {recent && last && !last.postUrl && !opened &&
        (adding ? (
          <form className="paste-row" onSubmit={saveLink}>
            <input type="url" inputMode="url" placeholder="Группт гарсан постын холбоос" value={link} onChange={(e) => setLink(e.target.value)} maxLength={LIMITS.link} autoFocus aria-label={`${group.name}: постын холбоос`} />
            <button className="btn primary sm" disabled={busy || !link.trim()}>{busy ? "…" : "Хадгалах"}</button>
          </form>
        ) : (
          <button className="link small muted again" onClick={() => setAdding(true)}>Постын холбоос нэмэх (заавал биш)</button>
        ))}
      {err && <p className="field-err">{err}</p>}
    </li>
  );
}
