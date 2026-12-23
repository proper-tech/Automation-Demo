"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LIMITS } from "@/lib/limits";

type Page = {
  id: string;
  name: string;
  access_token: string;
  category?: string;
  tasks?: string[];
  picture?: { data?: { url?: string } };
};

type ScheduledPost = {
  id: string;
  message?: string;
  scheduled_publish_time?: number | string;
  full_picture?: string;
};

type Result = { pageName: string; ok: boolean; text: string; url?: string };

type AuthConfig = { configured: boolean; redirectUri: string; scopes: string[] };

const TOKEN_KEY = "fbpp.userToken";

const AUTH_ERRORS: Record<string, string> = {
  not_configured: "Facebook Login тохируулаагүй байна. Доорх тохиргооны алхмуудыг хийнэ үү.",
  denied: "Та Facebook дээр зөвшөөрөл өгөөгүй тул холбогдсонгүй.",
  state: "Нэвтрэлт баталгаажсангүй (хугацаа дууссан байж магадгүй). Дахин оролдоно уу.",
  exchange:
    "Facebook-ээс токен авч чадсангүй. App ID, App Secret болон Redirect URI тохиргоогоо шалгана уу.",
  facebook: "Facebook нэвтрэлтийн үед алдаа гарлаа. Дахин оролдоно уу.",
};

const ENV_SAMPLE = "FB_APP_ID=таны_app_id\nFB_APP_SECRET=таны_app_secret";

async function api<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
  return data as T;
}

function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

function formatTime(t?: number | string) {
  if (t === undefined) return "";
  const d = typeof t === "number" ? new Date(t * 1000) : new Date(t);
  return d.toLocaleString("mn-MN", { dateStyle: "medium", timeStyle: "short" });
}

export default function Home() {
  // Token & pages
  const [token, setToken] = useState("");
  const [remember, setRemember] = useState(false);
  const [me, setMe] = useState<{ name: string } | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loadingPages, setLoadingPages] = useState(false);
  const [tokenMsg, setTokenMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [copied, setCopied] = useState("");

  // Composer
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [scheduleOn, setScheduleOn] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [posting, setPosting] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  // Listing from the agent dashboard that this post was filled from (/?listing=<id>).
  const [fromListing, setFromListing] = useState<{ id: string; title: string; status: string } | null>(null);
  const [listingMsg, setListingMsg] = useState("");

  // Scheduled list
  const [schedPageId, setSchedPageId] = useState("");
  const [scheduled, setScheduled] = useState<ScheduledPost[]>([]);
  const [loadingSched, setLoadingSched] = useState(false);
  const [schedErr, setSchedErr] = useState("");

  // On load: read Facebook Login setup, finish a login redirect, or restore a saved token.
  const started = useRef(false);
  useEffect(() => {
    // React dev mode runs effects twice; the login handoff must be picked up exactly once.
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const cfg = await api<AuthConfig>("/api/auth/config", { method: "GET" });
        setConfig(cfg);
      } catch {
        /* setup panel stays hidden */
      }

      const params = new URLSearchParams(window.location.search);
      const listingId = params.get("listing");
      if (listingId) loadListing(listingId);
      const authOk = params.get("auth") === "ok";
      const authError = params.get("auth_error");
      if (authOk || authError) window.history.replaceState(null, "", window.location.pathname);

      if (authError) {
        setTokenMsg({ ok: false, text: AUTH_ERRORS[authError] ?? AUTH_ERRORS.facebook });
        return;
      }
      if (authOk) {
        try {
          const s = await api<{ accessToken: string }>("/api/auth/session", { method: "POST" });
          setToken(s.accessToken);
          setRemember(true);
          persistToken(s.accessToken, true);
          await loadPages(s.accessToken, true);
        } catch (e) {
          setTokenMsg({ ok: false, text: (e as Error).message });
        }
        return;
      }
      try {
        const saved = localStorage.getItem(TOKEN_KEY);
        if (saved) {
          setToken(saved);
          setRemember(true);
          await loadPages(saved, true);
        }
      } catch {
        /* storage unavailable */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previews = useMemo(() => images.map((f) => URL.createObjectURL(f)), [images]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const selectedPages = pages.filter((p) => selected.includes(p.id));

  // Fill the composer with a listing's post text and photos from the agent dashboard.
  async function loadListing(id: string) {
    try {
      const [post, { listing }] = await Promise.all([
        api<{ message: string; images: string[] }>(`/api/listings/${encodeURIComponent(id)}/post`, { method: "GET" }),
        api<{ listing: { id: string; title: string; status: string } }>(`/api/listings/${encodeURIComponent(id)}`, {
          method: "GET",
        }),
      ]);
      setMessage(post.message);
      const files = await Promise.all(
        post.images.map(async (url, i) => {
          const blob = await (await fetch(url)).blob();
          const ext = blob.type.split("/")[1] || "jpg";
          return new File([blob], `listing-${i + 1}.${ext}`, { type: blob.type });
        }),
      );
      setImages(files.slice(0, 10));
      setFromListing({ id: listing.id, title: listing.title, status: listing.status });
      setListingMsg("");
    } catch (e) {
      setListingMsg(`Зарыг ачаалж чадсангүй: ${(e as Error).message}`);
    }
  }

  function persistToken(value: string, keep: boolean) {
    try {
      if (keep && value) localStorage.setItem(TOKEN_KEY, value);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  }

  async function loadPages(tokenArg?: string, keep = remember) {
    const t = (tokenArg ?? token).trim();
    setLoadingPages(true);
    setTokenMsg(null);
    try {
      const data = await api<{ me: { name: string }; pages: Page[]; missing: string[] }>("/api/pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userToken: t }),
      });
      setMe(data.me);
      setPages(data.pages);
      setMissing(data.missing ?? []);
      setSelected(data.pages.length === 1 ? [data.pages[0].id] : []);
      setSchedPageId(data.pages[0]?.id ?? "");
      persistToken(t, keep);
      setTokenMsg({
        ok: data.pages.length > 0,
        text: data.pages.length
          ? `${data.pages.length} хуудас олдлоо`
          : "Хуудас олдсонгүй. Нэвтрэх үед хуудсуудаа сонгосон эсэхээ шалгана уу.",
      });
    } catch (e) {
      setPages([]);
      setMe(null);
      setMissing([]);
      setTokenMsg({ ok: false, text: (e as Error).message });
    } finally {
      setLoadingPages(false);
    }
  }

  function disconnect() {
    setToken("");
    setMe(null);
    setPages([]);
    setSelected([]);
    setMissing([]);
    setScheduled([]);
    setResults([]);
    setTokenMsg(null);
    persistToken("", false);
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  async function exchangeToken() {
    setTokenMsg(null);
    try {
      const data = await api<{ accessToken: string; expiresIn?: number }>("/api/token/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userToken: token.trim() }),
      });
      setToken(data.accessToken);
      persistToken(data.accessToken, remember);
      const days = data.expiresIn ? Math.round(data.expiresIn / 86400) : 60;
      setTokenMsg({ ok: true, text: `Урт хугацааны токен авлаа (~${days} хоног). Одоо хуудсаа татна уу.` });
    } catch (e) {
      setTokenMsg({ ok: false, text: (e as Error).message });
    }
  }

  function togglePage(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  function addImages(files: FileList | null) {
    if (!files) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    setImages((prev) => [...prev, ...list].slice(0, 10));
  }

  function enableSchedule(on: boolean) {
    setScheduleOn(on);
    if (on && !scheduleAt) setScheduleAt(toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  }

  const minSchedule = toLocalInputValue(new Date(Date.now() + 11 * 60 * 1000));
  const maxSchedule = toLocalInputValue(new Date(Date.now() + 29 * 24 * 60 * 60 * 1000));

  async function submit() {
    setResults([]);
    if (!selectedPages.length) {
      setResults([{ pageName: "", ok: false, text: "Дор хаяж нэг хуудас сонгоно уу" }]);
      return;
    }
    let scheduledUnix = "";
    if (scheduleOn) {
      const t = new Date(scheduleAt).getTime();
      if (!scheduleAt || Number.isNaN(t)) {
        setResults([{ pageName: "", ok: false, text: "Хуваарийн огноо, цагаа сонгоно уу" }]);
        return;
      }
      scheduledUnix = String(Math.floor(t / 1000));
    }

    setPosting(true);
    const out: Result[] = [];
    for (const page of selectedPages) {
      const fd = new FormData();
      fd.append("pageId", page.id);
      fd.append("pageToken", page.access_token);
      fd.append("message", message);
      fd.append("link", link);
      if (scheduledUnix) fd.append("scheduledAt", scheduledUnix);
      images.forEach((img) => fd.append("images", img, img.name));
      try {
        const r = await api<{ id: string; scheduled: boolean; permalink?: string }>("/api/post", {
          method: "POST",
          body: fd,
        });
        out.push({
          pageName: page.name,
          ok: true,
          text: r.scheduled ? `Хуваарьт оруулав: ${formatTime(Number(scheduledUnix))}` : "Нийтлэгдлээ",
          url: r.permalink,
        });
      } catch (e) {
        out.push({ pageName: page.name, ok: false, text: (e as Error).message });
      }
      setResults([...out]);
    }
    setPosting(false);

    // Tell the dashboard this listing has been posted.
    if (fromListing && out.some((r) => r.ok)) {
      await fetch(`/api/listings/${fromListing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "posted" }),
      }).catch(() => undefined);
    }

    if (out.every((r) => r.ok)) {
      setFromListing(null);
      setMessage("");
      setLink("");
      setImages([]);
    }
    if (scheduledUnix && schedPageId) loadScheduled(schedPageId);
  }

  async function loadScheduled(pageId = schedPageId) {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return;
    setLoadingSched(true);
    setSchedErr("");
    try {
      const data = await api<{ posts: ScheduledPost[] }>("/api/scheduled", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId: page.id, pageToken: page.access_token }),
      });
      setScheduled(data.posts);
    } catch (e) {
      setSchedErr((e as Error).message);
      setScheduled([]);
    } finally {
      setLoadingSched(false);
    }
  }

  async function cancelScheduled(postId: string) {
    const page = pages.find((p) => p.id === schedPageId);
    if (!page) return;
    if (!confirm("Энэ хуваарьт постыг устгах уу? Буцаах боломжгүй.")) return;
    try {
      await api("/api/scheduled", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, pageToken: page.access_token }),
      });
      setScheduled((s) => s.filter((p) => p.id !== postId));
    } catch (e) {
      setSchedErr((e as Error).message);
    }
  }

  const canPost = selected.length > 0 && (message.trim() || link.trim() || images.length > 0) && !posting;

  return (
    <main className="page narrow">
      <header className="page-head">
        <div>
          <h1>Гараар пост</h1>
          <p className="muted">Facebook хуудас руу шууд эсвэл товлосон цагт гараар нийтэлнэ.</p>
        </div>
      </header>

      {/* Listings are posted by the automation. Posting them here as well puts the same listing up twice. */}
      <div className="note warn-note">
        <strong>Ихэнх агентад энэ хуудас хэрэггүй.</strong> Зарууд «Нийтлэх» товч дарахад Facebook, Instagram-д
        автоматаар гардаг. Энд зараа дахин пост хийвэл нэг зар хоёр удаа гарна. Зөвхөн зарын бус мэдээ, зарлал
        оруулахад ашиглана уу.
      </div>
      {fromListing && (fromListing.status === "ready" || fromListing.status === "posted") && (
        <p className="note err-note">
          <strong>Анхаар:</strong> «{fromListing.title}» зар{" "}
          {fromListing.status === "posted" ? "Facebook-т аль хэдийн гарсан" : "удахгүй автоматаар нийтлэгдэнэ"}.
          Энд нийтэлбэл давхардана.
        </p>
      )}

      {fromListing && (
        <p className="banner">
          <strong>{fromListing.title}</strong> зарын мэдээллээр постыг бөглөлөө. Нийтэлсний дараа зар
          «Пост хийсэн» төлөвт шилжинэ.
        </p>
      )}
      {listingMsg && <p className="err">{listingMsg}</p>}

      {/* STEP 1: TOKEN */}
      <section className="card">
        <h2>
          <span className="step">1</span> Facebook-т холбогдох
        </h2>

        {me ? (
          <div className="connected">
            <div className="avatar">{me.name[0]}</div>
            <div className="pinfo">
              <strong>{me.name}</strong>
              <span className="muted small">Холбогдсон · токен энэ хөтөч дээр хадгалагдсан</span>
            </div>
            <button className="ghost" onClick={() => loadPages()} disabled={loadingPages}>
              {loadingPages ? "Татаж байна…" : "Шинэчлэх"}
            </button>
            <button className="danger" onClick={disconnect}>
              Салгах
            </button>
          </div>
        ) : config?.configured ? (
          <>
            <p className="muted small">
              Facebook-ээр нэвтрээд удирдах хуудсуудаа сонгоход шаардлагатай токенууд автоматаар авагдана.
            </p>
            <a className="fb-btn" href="/api/auth/login">
              Facebook-ээр нэвтрэх
            </a>
          </>
        ) : (
          config && (
            <div className="setup">
              <p>
                <strong>Facebook холболт хараахан тохируулагдаагүй байна.</strong> Энэ тохиргоог платформын
                админ нэг л удаа хийнэ. Агентууд үүнийг хийх шаардлагагүй: тохируулсны дараа тэд зөвхөн
                «Facebook-ээр нэвтрэх» товч дарна.
              </p>
              <details className="manual">
              <summary>Админд зориулсан тохиргооны заавар</summary>
              <ol>
                <li>
                  <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">
                    developers.facebook.com/apps
                  </a>{" "}
                  дээр <b>Create App</b> дарж апп үүсгэнэ.
                </li>
                <li>
                  Апп дээрээ <b>Facebook Login</b> бүтээгдэхүүнийг нэмнэ. Түүний <b>Settings</b> доторх{" "}
                  <b>Valid OAuth Redirect URIs</b> талбарт дараах хаягийг оруулна (localhost дээр Development
                  горимд автоматаар зөвшөөрөгддөг):
                  <div className="copy">
                    <code>{config.redirectUri}</code>
                    <button className="ghost" onClick={() => copyText(config.redirectUri, "uri")}>
                      {copied === "uri" ? "Хуулсан ✓" : "Хуулах"}
                    </button>
                  </div>
                </li>
                <li>
                  <b>App settings → Basic</b> хэсгээс <b>App ID</b>, <b>App Secret</b>-ээ авна.
                </li>
                <li>
                  Төслийн үндсэн хавтсанд <code>.env.local</code> файл үүсгээд дараахыг бичнэ:
                  <div className="copy">
                    <pre>{ENV_SAMPLE}</pre>
                    <button className="ghost" onClick={() => copyText(ENV_SAMPLE, "env")}>
                      {copied === "env" ? "Хуулсан ✓" : "Хуулах"}
                    </button>
                  </div>
                </li>
                <li>
                  Серверээ дахин асаагаад (<code>npm run dev</code>) энэ хуудсыг шинэчилнэ.
                </li>
              </ol>
              <p className="muted small">
                Нэвтрэх үед авах эрхүүд: {config.scopes.map((s) => <code key={s}>{s}</code>)}
              </p>
              </details>
            </div>
          )
        )}

        {tokenMsg && <p className={tokenMsg.ok ? "ok" : "err"}>{tokenMsg.text}</p>}
        {missing.length > 0 && (
          <p className="err small">
            Дутуу эрх: {missing.join(", ")}. {config?.configured ? "Салгаад дахин нэвтэрч" : "Токеноо дахин авч"},
            бүх эрхийг зөвшөөрнө үү.
          </p>
        )}

        {!me && (
          <details className="manual">
            <summary>Токеноо гараар оруулах</summary>
            <p className="muted small">
              Graph API Explorer-оос авсан User Access Token. Шаардлагатай эрхүүд: <code>pages_show_list</code>
              <code>pages_manage_posts</code>
              <code>pages_read_engagement</code>
            </p>
            <textarea
              className="token"
              rows={3}
              placeholder="EAAG..."
              value={token}
              onChange={(e) => setToken(e.target.value)}
              maxLength={LIMITS.token}
              spellCheck={false}
            />
            <div className="row">
              <label className="check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Энэ хөтөч дээр хадгалах
              </label>
              <div className="spacer" />
              {config?.configured && (
                <button className="ghost" onClick={exchangeToken} disabled={!token.trim()}>
                  Урт хугацааны болгох
                </button>
              )}
              <button onClick={() => loadPages()} disabled={!token.trim() || loadingPages}>
                {loadingPages ? "Татаж байна…" : "Хуудсаа татах"}
              </button>
            </div>
          </details>
        )}
      </section>

      {/* STEP 2: PAGES */}
      {pages.length > 0 && (
        <section className="card">
          <h2>
            <span className="step">2</span> Хуудас сонгох
            <span className="count">{selected.length} сонгосон</span>
          </h2>
          <div className="pages">
            {pages.map((p) => {
              const on = selected.includes(p.id);
              const canCreate = !p.tasks || p.tasks.includes("CREATE_CONTENT");
              return (
                <button
                  key={p.id}
                  className={`fbpage ${on ? "on" : ""}`}
                  onClick={() => togglePage(p.id)}
                  disabled={!canCreate}
                  title={canCreate ? "" : "Энэ хуудсанд пост хийх эрхгүй"}
                >
                  {p.picture?.data?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.picture.data.url} alt="" />
                  ) : (
                    <div className="avatar">{p.name[0]}</div>
                  )}
                  <div className="pinfo">
                    <strong>{p.name}</strong>
                    <span className="muted small">{p.category}</span>
                  </div>
                  <span className="tick">{on ? "✓" : ""}</span>
                </button>
              );
            })}
          </div>
          {pages.length > 1 && (
            <div className="row">
              <button className="link" onClick={() => setSelected(pages.map((p) => p.id))}>
                Бүгдийг сонгох
              </button>
              <button className="link" onClick={() => setSelected([])}>
                Цуцлах
              </button>
            </div>
          )}
        </section>
      )}

      {/* STEP 3: COMPOSER */}
      {pages.length > 0 && (
        <section className="card">
          <h2>
            <span className="step">3</span> Пост
          </h2>
          <textarea
            rows={6}
            placeholder="Юу бичих вэ?"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={LIMITS.postMessage}
          />
          <input
            type="url"
            placeholder="Линк (заавал биш): https://..."
            value={link}
            onChange={(e) => setLink(e.target.value)}
            maxLength={LIMITS.link}
          />
          {images.length > 0 && link && (
            <p className="muted small">Зурагтай пост дээр линк нь текстийн төгсгөлд нэмэгдэнэ.</p>
          )}

          <div
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addImages(e.dataTransfer.files);
            }}
          >
            <label>
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  addImages(e.target.files);
                  e.target.value = "";
                }}
              />
              Зураг сонгох эсвэл энд чирж оруулах (10 хүртэл, тус бүр 10MB хүртэл)
            </label>
          </div>
          {images.length > 0 && (
            <div className="thumbs">
              {previews.map((src, i) => (
                <div className="thumb" key={src}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                  <button onClick={() => setImages((imgs) => imgs.filter((_, j) => j !== i))}>×</button>
                </div>
              ))}
            </div>
          )}

          <div className="schedule">
            <label className="check">
              <input type="checkbox" checked={scheduleOn} onChange={(e) => enableSchedule(e.target.checked)} />
              Хуваарьт пост
            </label>
            {scheduleOn && (
              <>
                <input
                  type="datetime-local"
                  value={scheduleAt}
                  min={minSchedule}
                  max={maxSchedule}
                  onChange={(e) => setScheduleAt(e.target.value)}
                />
                <span className="muted small">10 минутаас 30 хоногийн дотор</span>
              </>
            )}
          </div>

          <div className="row">
            <div className="spacer" />
            <button className="primary" onClick={submit} disabled={!canPost}>
              {posting
                ? "Илгээж байна…"
                : scheduleOn
                  ? `Хуваарьт оруулах (${selected.length})`
                  : `Нийтлэх (${selected.length})`}
            </button>
          </div>

          {results.length > 0 && (
            <ul className="results">
              {results.map((r, i) => (
                <li key={i} className={r.ok ? "ok" : "err"}>
                  {r.pageName && <strong>{r.pageName}: </strong>}
                  {r.text}{" "}
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noreferrer">
                      Facebook дээр нээх
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          {results.some((r) => r.ok && r.url) && (
            <p className="note share-tip">
              <strong>Групп руу хуваалцах бол:</strong> «Facebook дээр нээх» дарж, постын доорх{" "}
              <b>Share (Хуваалцах)</b> → <b>Share to a group (Групп руу хуваалцах)</b>-ийг сонгоно уу.
            </p>
          )}
        </section>
      )}

      {/* STEP 4: SCHEDULED */}
      {pages.length > 0 && (
        <section className="card">
          <h2>
            <span className="step">4</span> Хуваарьт постууд
          </h2>
          <div className="row">
            <select
              value={schedPageId}
              onChange={(e) => {
                setSchedPageId(e.target.value);
                setScheduled([]);
              }}
            >
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button className="ghost" onClick={() => loadScheduled()} disabled={loadingSched}>
              {loadingSched ? "Ачаалж байна…" : "Шинэчлэх"}
            </button>
          </div>
          {schedErr && <p className="err">{schedErr}</p>}
          {!loadingSched && scheduled.length === 0 && !schedErr && (
            <p className="muted small">Хуваарьт пост алга (эсвэл &quot;Шинэчлэх&quot; дарна уу).</p>
          )}
          <ul className="sched">
            {scheduled.map((p) => (
              <li key={p.id}>
                {p.full_picture && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.full_picture} alt="" />
                )}
                <div className="sinfo">
                  <span className="when">{formatTime(p.scheduled_publish_time)}</span>
                  <span className="msg">{p.message || <em className="muted">(текстгүй)</em>}</span>
                </div>
                <button className="danger" onClick={() => cancelScheduled(p.id)}>
                  Устгах
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}


      <footer className="muted small">
        Хуудасны токенууд серверт шифрлэгдэж хадгалагдана. <a href="/privacy">Нууцлалын бодлого</a>
      </footer>
    </main>
  );
}
