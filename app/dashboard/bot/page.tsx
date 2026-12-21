"use client";

import { useEffect, useRef, useState } from "react";
import { BotConfig, LIMITS, MenuItem } from "@/lib/botConfig";
import { Icon } from "../Icon";

type PageSummary = {
  id: string;
  name: string;
  pictureUrl: string | null;
  active: boolean;
  lastError: string | null;
  ready: boolean;
};

type BotData = {
  config: BotConfig;
  active: boolean;
  lastError: string | null;
  problems: string[];
  providers: { gemini: boolean; anthropic: boolean };
  creditsPerReply: number;
};

type ServerInfo = {
  configured: boolean;
  webhookUrl: string;
  verifyTokenSet: boolean;
  providers: { gemini: boolean; anthropic: boolean };
};

type Msg = { ok: boolean; text: string } | null;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
  return data as T;
}
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const newId = () => Math.random().toString(36).slice(2, 10);
const CONNECT_URL = "/api/auth/login?next=bot";

export default function BotPage() {
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [server, setServer] = useState<ServerInfo | null>(null);
  const [pageId, setPageId] = useState("");
  const [data, setData] = useState<BotData | null>(null);
  const [config, setConfig] = useState<BotConfig | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [copied, setCopied] = useState(false);

  async function loadPages() {
    const d = await api<{ pages: PageSummary[] }>("/api/bot/pages");
    setPages(d.pages);
    setPageId((cur) => (d.pages.some((p) => p.id === cur) ? cur : d.pages[0]?.id ?? ""));
  }

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const connected = new URLSearchParams(window.location.search).get("connected");
    if (connected) {
      window.history.replaceState(null, "", window.location.pathname);
      setMsg(
        connected === "1"
          ? { ok: true, text: "Facebook хуудсууд холбогдлоо." }
          : { ok: false, text: "Хуудсуудыг хадгалж чадсангүй. Дахин холбож үзнэ үү." },
      );
    }
    api<ServerInfo>("/api/auth/config").then(setServer).catch(() => undefined);
    loadPages().catch((e) => setMsg({ ok: false, text: (e as Error).message }));
  }, []);

  useEffect(() => {
    if (!pageId) {
      setData(null);
      setConfig(null);
      return;
    }
    let stale = false;
    setData(null);
    setConfig(null);
    api<BotData>(`/api/bot?pageId=${encodeURIComponent(pageId)}`)
      .then((d) => {
        if (stale) return;
        setData(d);
        setConfig(d.config);
        setDirty(false);
      })
      .catch((e) => !stale && setMsg({ ok: false, text: (e as Error).message }));
    return () => {
      stale = true;
    };
  }, [pageId]);

  function set<K extends keyof BotConfig>(key: K, value: BotConfig[K]) {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
    setDirty(true);
  }
  function setItem(id: string, patch: Partial<MenuItem>) {
    if (config) set("menu", config.menu.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  function moveItem(index: number, by: number) {
    if (!config) return;
    const list = [...config.menu];
    const target = index + by;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    set("menu", list);
  }

  async function save() {
    if (!config) return false;
    setBusy("save");
    setMsg(null);
    try {
      const r = await api<{ config: BotConfig; problems: string[] }>("/api/bot", json("PUT", { pageId, config }));
      setConfig(r.config);
      setData((d) => (d ? { ...d, config: r.config, problems: r.problems } : d));
      setDirty(false);
      setMsg({ ok: true, text: "Хадгаллаа." });
      loadPages().catch(() => undefined);
      return true;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy("");
    }
  }

  async function toggleActive(activate: boolean) {
    if (activate && dirty && !(await save())) return;
    setBusy("active");
    setMsg(null);
    try {
      const r = await api<{ active: boolean }>(
        "/api/bot",
        json("POST", { pageId, action: activate ? "activate" : "deactivate" }),
      );
      setData((d) => (d ? { ...d, active: r.active, lastError: null } : d));
      setMsg({ ok: true, text: r.active ? "Чатбот аслаа." : "Чатбот унтарлаа." });
      loadPages().catch(() => undefined);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy("");
    }
  }

  async function disconnect() {
    const page = pages?.find((p) => p.id === pageId);
    if (!page) return;
    if (!confirm(`"${page.name}" хуудсыг салгах уу? Чатбот зогсож, тохиргоо болон ярианы түүх устана.`)) return;
    try {
      await api("/api/bot/pages", json("DELETE", { pageId }));
      setMsg({ ok: true, text: "Хуудас салгагдлаа." });
      await loadPages();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  const noAiKey = data ? !data.providers.gemini && !data.providers.anthropic : false;
  const webhookLocal = server?.webhookUrl.includes("localhost") || server?.webhookUrl.includes("127.0.0.1");

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>Чатбот</h1>
          <p className="muted">
            Facebook хуудасныхаа Messenger болон сэтгэгдэлд автоматаар хариулах тохиргоо. Хуудас бүр өөрийн цэс, мэдлэг,
            хариулттай.
          </p>
        </div>
        {pages && pages.length > 0 && (
          <div className="head-actions">
            <a className="btn ghost" href={CONNECT_URL}>
              <Icon name="plus" /> Хуудас нэмэх
            </a>
          </div>
        )}
      </header>

      {msg && <p className={msg.ok ? "note ok-note" : "note err-note"}>{msg.text}</p>}

      {server && (!server.verifyTokenSet || webhookLocal) && (
        <p className="note err-note">
          Чатбот одоогоор мэдэгдэл хүлээн авах боломжгүй:{" "}
          {!server.verifyTokenSet
            ? "серверт FB_VERIFY_TOKEN тохируулаагүй байна."
            : "апп localhost дээр ажиллаж байна, Facebook энд хүрч чадахгүй."}{" "}
          Тохиргоогоо хадгалж болно, харин ажиллуулахын тулд админ <code>docs/chatbot-setup.md</code> дахь алхмуудыг хийнэ.
        </p>
      )}

      {pages === null && <p className="muted">Ачаалж байна…</p>}

      {pages && pages.length === 0 && (
        <section className="card">
          <h2>Facebook хуудсаа холбох</h2>
          <p className="muted">
            Facebook-ээр нэвтэрч чатбот ажиллуулах хуудсуудаа сонгоно. Хуудасны токен серверт шифрлэгдэж хадгалагдана,
            ингэснээр таныг байхгүй үед ч бот хариулна.
          </p>
          {server && !server.configured ? (
            <p className="note err-note">Facebook апп тохируулаагүй байна. Эхлээд «Facebook пост» хуудасны тохиргоог хийнэ үү.</p>
          ) : (
            <a className="fb-btn" href={CONNECT_URL}>
              Facebook хуудсаа холбох
            </a>
          )}
          <p className="muted small">
            «Facebook пост» дээр өмнө нь холбогдсон байсан ч чатботод зориулж нэг удаа дахин холбох шаардлагатай: мессеж
            илгээх зэрэг нэмэлт эрх хэрэгтэй.
          </p>
        </section>
      )}

      {pages && pages.length > 0 && (
        <section className="card">
          <div className="row">
            <select value={pageId} onChange={(e) => setPageId(e.target.value)} aria-label="Хуудас">
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.active ? " · ажиллаж байна" : ""}
                </option>
              ))}
            </select>
            {data && <span className={data.active ? "bot-state on" : "bot-state"}>{data.active ? "Ажиллаж байна" : "Унтраалттай"}</span>}
            <button className="danger" onClick={disconnect}>
              Салгах
            </button>
          </div>
          {data?.lastError && (
            <p className="err small">
              Сүүлийн алдаа: {data.lastError} Токены алдаа бол «Хуудас нэмэх» дарж Facebook-ээ дахин холбоно уу.
            </p>
          )}
        </section>
      )}

      {config && data && (
        <>
          {/* MENU */}
          <section className="card">
            <h2>
              <label className="check">
                <input type="checkbox" checked={config.menuEnabled} onChange={(e) => set("menuEnabled", e.target.checked)} />
                Цэсийн бот
              </label>
            </h2>
            <p className="muted small">
              Хэрэглэгч товч дарахад таны бичсэн бэлэн хариуг илгээнэ. Товчнууд Messenger-ийн байнгын цэсэнд бас гарна.
            </p>
            {config.menuEnabled && (
              <>
                <label className="field">
                  <span>Мэндчилгээ</span>
                  <textarea rows={2} value={config.greeting} onChange={(e) => set("greeting", e.target.value)} />
                </label>
                {config.menu.map((item, i) => (
                  <div className="bot-item" key={item.id}>
                    <div className="row">
                      <input
                        type="text"
                        placeholder="Товчны нэр (жишээ: Үнэ)"
                        maxLength={LIMITS.title}
                        value={item.title}
                        onChange={(e) => setItem(item.id, { title: e.target.value })}
                      />
                      <button className="ghost" title="Дээш" onClick={() => moveItem(i, -1)} disabled={i === 0}>
                        ↑
                      </button>
                      <button className="ghost" title="Доош" onClick={() => moveItem(i, 1)} disabled={i === config.menu.length - 1}>
                        ↓
                      </button>
                      <button className="danger" title="Устгах" onClick={() => set("menu", config.menu.filter((m) => m.id !== item.id))}>
                        ×
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      placeholder="Энэ товчийг дарахад илгээх хариу"
                      maxLength={LIMITS.reply}
                      value={item.reply}
                      onChange={(e) => setItem(item.id, { reply: e.target.value })}
                    />
                  </div>
                ))}
                {config.menu.length < LIMITS.menuItems && (
                  <button className="ghost" onClick={() => set("menu", [...config.menu, { id: newId(), title: "", reply: "" }])}>
                    + Товч нэмэх
                  </button>
                )}
                <p className="muted small">Товчны нэр {LIMITS.title} тэмдэгт хүртэл. Нэр эсвэл хариу нь хоосон товч хадгалагдахгүй.</p>
              </>
            )}
          </section>

          {/* OPERATOR */}
          <section className="card">
            <h2>
              <label className="check">
                <input type="checkbox" checked={config.operatorEnabled} onChange={(e) => set("operatorEnabled", e.target.checked)} />
                «Агенттай холбогдох» товч
              </label>
            </h2>
            <p className="muted small">
              Хэрэглэгч энэ товчийг дарвал бот түр зогсож, та өөрөө хариулна. Хэрэглэгч цэсний өөр товч дарвал бот буцаж
              асна.
            </p>
            {config.operatorEnabled && (
              <>
                <div className="cols2">
                  <label className="field">
                    <span>Товчны нэр</span>
                    <input type="text" maxLength={LIMITS.title} value={config.operatorTitle} onChange={(e) => set("operatorTitle", e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Бот зогсох хугацаа (цаг)</span>
                    <input type="number" min={1} max={72} value={config.handoffHours} onChange={(e) => set("handoffHours", Number(e.target.value))} />
                  </label>
                </div>
                <label className="field">
                  <span>Хэрэглэгчид илгээх хариу</span>
                  <textarea rows={2} value={config.operatorReply} onChange={(e) => set("operatorReply", e.target.value)} />
                </label>
              </>
            )}
          </section>

          {/* AI */}
          <section className="card">
            <h2>
              <label className="check">
                <input type="checkbox" checked={config.aiEnabled} onChange={(e) => set("aiEnabled", e.target.checked)} />
                AI чатбот
              </label>
            </h2>
            <p className="muted small">
              Хэрэглэгч чөлөөт асуулт бичихэд AI зөвхөн доорх мэдлэгт тулгуурлан хариулна. AI хариулт бүр таны сарын
              кредитээс {data.creditsPerReply} кредит зарцуулна. AI заримдаа алддаг тул үнэ зэрэг чухал мэдээллийг цэсний
              товчоор өгөх нь найдвартай.
            </p>
            {config.aiEnabled && (
              <>
                {noAiKey && <p className="note err-note">Серверт AI-ийн түлхүүр тохируулаагүй байна. Админд хандана уу.</p>}
                <label className="field">
                  <span>AI загвар</span>
                  <select value={config.aiProvider} onChange={(e) => set("aiProvider", e.target.value as BotConfig["aiProvider"])}>
                    <option value="">Автомат</option>
                    <option value="gemini" disabled={!data.providers.gemini}>
                      Gemini{data.providers.gemini ? "" : " (тохируулаагүй)"}
                    </option>
                    <option value="anthropic" disabled={!data.providers.anthropic}>
                      Claude{data.providers.anthropic ? "" : " (тохируулаагүй)"}
                    </option>
                  </select>
                </label>
                <label className="field">
                  <span>Мэдлэг</span>
                  <textarea
                    rows={12}
                    maxLength={LIMITS.knowledge}
                    placeholder={
                      "Үзлэг товлох\n(Түлхүүр үг: үзэх, үзлэг, uzeh, uzleg)\nАжлын өдөр 10:00-18:00 цагт урьдчилж товлоно. Утас: ...\n\nЗээл, лизинг\n(Түлхүүр үг: зээл, лизинг, zeel, lizing)\n..."
                    }
                    value={config.knowledge}
                    onChange={(e) => set("knowledge", e.target.value)}
                  />
                </label>
                <p className="muted small">
                  {config.knowledge.length.toLocaleString()} / {LIMITS.knowledge.toLocaleString()} тэмдэгт. Сэдэв бүрийг гарчигтай
                  бичиж, хүмүүсийн хэрэглэдэг үгсийг кирилл болон галигаар нэмбэл хариулт сайжирна. Үйлчлүүлэгчийн хувийн
                  мэдээлэл, дотоод үнэ бүү оруул.
                </p>
                <label className="field">
                  <span>Нэмэлт дүрэм (заавал биш)</span>
                  <textarea
                    rows={3}
                    maxLength={LIMITS.rules}
                    placeholder="Жишээ: Үзлэг товлохыг хүсвэл утасны дугаарыг нь асуу."
                    value={config.aiRules}
                    onChange={(e) => set("aiRules", e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Мэдэхгүй үед өгөх хариу</span>
                  <textarea rows={2} value={config.aiFallback} onChange={(e) => set("aiFallback", e.target.value)} />
                </label>
              </>
            )}
          </section>

          {/* COMMENTS */}
          <section className="card">
            <h2>
              <label className="check">
                <input type="checkbox" checked={config.commentEnabled} onChange={(e) => set("commentEnabled", e.target.checked)} />
                Сэтгэгдлийн автомат хариулт
              </label>
            </h2>
            <p className="muted small">
              Постын доор сэтгэгдэл бичсэн хүнд чатаар мэдээлэл илгээж, сэтгэгдэлд нь хариулна. Нэг сэтгэгдэлд нэг л мессеж
              явна.
            </p>
            {config.commentEnabled && (
              <>
                <label className="field">
                  <span>Түлхүүр үгс (таслалаар тусгаарлана; хоосон бол бүх сэтгэгдэлд хариулна)</span>
                  <input type="text" placeholder="үнэ, une, хаана, haana" value={config.commentKeywords} onChange={(e) => set("commentKeywords", e.target.value)} />
                </label>
                <label className="field">
                  <span>Чатаар илгээх мессеж</span>
                  <textarea rows={4} value={config.commentDm} onChange={(e) => set("commentDm", e.target.value)} />
                </label>
                <label className="field">
                  <span>Сэтгэгдлийн доор бичих хариу</span>
                  <textarea rows={2} value={config.commentReply} onChange={(e) => set("commentReply", e.target.value)} />
                </label>
              </>
            )}
          </section>

          {/* ACTIONS */}
          <section className="card bot-actions">
            {data.problems.length > 0 && !dirty && !data.active && (
              <ul className="bot-problems">
                {data.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <div className="row">
              <span className="muted small">{dirty ? "Хадгалаагүй өөрчлөлт байна" : ""}</span>
              <div className="spacer" />
              <button className="ghost" onClick={save} disabled={!dirty || busy !== ""}>
                {busy === "save" ? "Хадгалж байна…" : "Хадгалах"}
              </button>
              {data.active ? (
                <button className="danger" onClick={() => toggleActive(false)} disabled={busy !== ""}>
                  {busy === "active" ? "…" : "Чатботыг унтраах"}
                </button>
              ) : (
                <button className="primary" onClick={() => toggleActive(true)} disabled={busy !== ""}>
                  {busy === "active" ? "Асааж байна…" : "Чатботыг асаах"}
                </button>
              )}
            </div>
          </section>
        </>
      )}

      {server && (
        <details className="manual">
          <summary>Админы тохиргоо (нэг удаа)</summary>
          <p className="muted small">
            Meta dashboard → Webhooks → Page дээр доорх хаягийг бүртгүүлж, <code>feed</code>, <code>messages</code>,{" "}
            <code>messaging_postbacks</code> талбаруудыг асаана. Дэлгэрэнгүй: <code>docs/chatbot-setup.md</code>
          </p>
          <div className="copy">
            <code>{server.webhookUrl}</code>
            <button
              className="ghost"
              onClick={() => {
                navigator.clipboard?.writeText(server.webhookUrl).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? "Хуулсан ✓" : "Хуулах"}
            </button>
          </div>
          <p className="muted small">
            Verify token: {server.verifyTokenSet ? "тохируулсан ✓" : "тохируулаагүй ✗"} · AI:{" "}
            {[server.providers.gemini && "Gemini", server.providers.anthropic && "Claude"].filter(Boolean).join(", ") || "тохируулаагүй ✗"}
          </p>
        </details>
      )}
    </div>
  );
}
