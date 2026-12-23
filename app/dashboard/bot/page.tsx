"use client";

import { useEffect, useRef, useState } from "react";
import { BotConfig, LIMITS, MenuItem, Provider } from "@/lib/botConfig";
import { Icon, type IconName } from "../Icon";
import { Loading } from "../Loading";
import { Activity } from "./Activity";
import { AiSetup } from "./AiSetup";
import { api, explainError, json } from "./api";
import { Sources } from "./Sources";
import { TestChat } from "./TestChat";

type PageSummary = {
  id: string;
  name: string;
  pictureUrl: string | null;
  active: boolean;
  lastError: string | null;
};

type BotData = {
  config: BotConfig;
  active: boolean;
  lastError: string | null;
  problems: string[];
  providers: { gemini: boolean; anthropic: boolean };
  keys: { provider: Provider; last4: string }[];
  creditsPerReply: number;
};

type ServerInfo = {
  configured: boolean;
  webhookUrl: string;
  verifyTokenSet: boolean;
  providers: { gemini: boolean; anthropic: boolean };
};

type Msg = { ok: boolean; text: string } | null;

const newId = () => Math.random().toString(36).slice(2, 10);
const CONNECT_URL = "/api/auth/login?next=bot";

const KNOWLEDGE_TEMPLATE = `Бидний тухай
Нэр:
Юу хийдэг:
Хаяг:
Утас:
Ажиллах цаг:

Үнэ
(бараа, үйлчилгээ бүрийг нэг мөрөнд)

Захиалга
(хэрхэн захиалах, урьдчилгаа)

Хүргэлт
(үнэ, хугацаа)

Төлбөр
(данс, QPay, бэлэн)

Буцаалт, солилт
`;

function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={on ? "switch on" : "switch"} onClick={() => onChange(!on)} disabled={disabled}>
      <span />
    </button>
  );
}

// One chatbot feature: a row with its on/off switch, and its settings underneath when opened.
function Feature({
  icon, title, summary, on, onToggle, open, onOpen, children,
}: {
  icon: IconName; title: string; summary: string; on: boolean; onToggle: (v: boolean) => void;
  open: boolean; onOpen: () => void; children: React.ReactNode;
}) {
  return (
    <section className={open ? "card feature open" : "card feature"}>
      <div className="feature-head">
        <button type="button" className="feature-open" aria-expanded={open} onClick={onOpen}>
          <span className={on ? "feature-icon on" : "feature-icon"}><Icon name={icon} /></span>
          <span className="feature-text">
            <strong>{title}</strong>
            <span className="muted small">{summary}</span>
          </span>
          <span className="feature-more">{open ? "Хаах" : "Тохируулах"}</span>
        </button>
        <Switch on={on} onChange={onToggle} label={title} />
      </div>
      {open && <div className="feature-body">{children}</div>}
    </section>
  );
}
type FeatureId = "menu" | "ai" | "comment" | "operator";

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
  const [docs, setDocs] = useState(0); // attached documents
  const [open, setOpen] = useState<FeatureId | null>(null);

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
    setDocs(0);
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
  function patch(p: Partial<BotConfig>) {
    setConfig((c) => (c ? { ...c, ...p } : c));
    setDirty(true);
  }
  // Switching a feature on opens its settings, so the next thing to fill in is in view.
  function toggleFeature(id: FeatureId, key: "menuEnabled" | "aiEnabled" | "commentEnabled" | "operatorEnabled", on: boolean) {
    set(key, on);
    if (on) setOpen(id);
  }
  function setItem(id: string, patch: Partial<MenuItem>) {
    if (config) set("menu", config.menu.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  // Attaching or removing documents can settle or create a "before you switch it on" problem.
  function refreshProblems() {
    api<BotData>(`/api/bot?pageId=${encodeURIComponent(pageId)}`)
      .then((d) => setData((cur) => (cur ? { ...cur, problems: d.problems } : cur)))
      .catch(() => undefined);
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
      setData((d) => (d ? { ...d, config: r.config, problems: r.problems, lastError: null } : d));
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

  const webhookLocal = server?.webhookUrl.includes("localhost") || server?.webhookUrl.includes("127.0.0.1");

  const page = pages?.find((p) => p.id === pageId);
  const error = data?.lastError ? explainError(data.lastError) : null;
  const toggle = (id: FeatureId) => setOpen((o) => (o === id ? null : id));

  return (
    <div className="page narrow bot-page">
      <header className="page-head">
        <div>
          <h1>Чатбот</h1>
          <p className="muted">Messenger болон сэтгэгдэлд таны өмнөөс автоматаар хариулна.</p>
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

      {pages === null && !msg && <Loading rows={3} bare />}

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
        <section className="card bot-status">
          <div className="bot-status-row">
            {page?.pictureUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="bot-pic" src={page.pictureUrl} alt="" />
            ) : (
              <div className="avatar bot-pic">{page?.name[0]}</div>
            )}
            <div className="bot-name">
              {pages.length > 1 ? (
                <select
                  value={pageId}
                  onChange={(e) => {
                    if (dirty && !confirm("Хадгалаагүй өөрчлөлт устана. Өөр хуудас руу шилжих үү?")) return;
                    setPageId(e.target.value);
                  }}
                  aria-label="Хуудас"
                >
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <strong>{page?.name}</strong>
              )}
              {data && (
                <span className={data.active ? "ok small" : "muted small"}>
                  {busy === "active" ? "Түр хүлээнэ үү…" : data.active ? "Ажиллаж байна" : "Унтраалттай"}
                </span>
              )}
            </div>
            {data && <Switch on={data.active} onChange={toggleActive} label="Чатбот" disabled={busy !== ""} />}
          </div>
          {data && !data.active && data.problems.length > 0 && !dirty && (
            <div className="bot-todo">
              <strong>Асаахын өмнө:</strong>
              <ul>
                {data.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {error && (
            <div className="note err-note">
              {error.text}{" "}
              {error.reconnect && <a href={CONNECT_URL}>Дахин холбох</a>}
              <details>
                <summary className="muted small">Дэлгэрэнгүй</summary>
                <p className="small">{data?.lastError}</p>
              </details>
            </div>
          )}
        </section>
      )}

      {config && data && (
        <>
          <Feature
            icon="menu"
            title="Цэсийн товчнууд"
            summary={config.menuEnabled ? (config.menu.length ? config.menu.map((m) => m.title || "…").join(" · ") : "Товч нэмээгүй байна") : "Товч дарахад бэлэн хариу илгээнэ"}
            on={config.menuEnabled}
            onToggle={(v) => toggleFeature("menu", "menuEnabled", v)}
            open={open === "menu"}
            onOpen={() => toggle("menu")}
          >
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
          </Feature>

          <Feature
            icon="spark"
            title="AI хариулт"
            summary={config.aiEnabled ? (config.knowledge || docs > 0 ? `Таны мэдээллээс хариулна${docs > 0 ? ` · ${docs} файл` : ""}` : "Бизнесийнхээ мэдээллийг бичнэ үү") : "Чөлөөт асуултад AI хариулна"}
            on={config.aiEnabled}
            onToggle={(v) => toggleFeature("ai", "aiEnabled", v)}
            open={open === "ai"}
            onOpen={() => toggle("ai")}
          >
            <AiSetup
              key={pageId}
              config={config}
              patch={patch}
              initialKeys={data.keys}
              platformReady={data.providers.gemini || data.providers.anthropic}
              credits={data.creditsPerReply}
            />
            <label className="field">
              <span className="bot-label">Бизнесийн мэдээлэл</span>
              <span className="muted small">AI зөвхөн энд бичсэн болон доор хавсаргасан мэдээллээс хариулна. Дотоод, нууц мэдээлэл бүү оруул.</span>
              <textarea
                rows={10}
                maxLength={LIMITS.knowledge}
                placeholder="Жишээ: Хүргэлт 5,000₮, 1-2 хоногт хүргэнэ."
                value={config.knowledge}
                onChange={(e) => set("knowledge", e.target.value)}
              />
            </label>
            {!config.knowledge.trim() && docs === 0 && (
              <button type="button" className="ghost template" onClick={() => set("knowledge", KNOWLEDGE_TEMPLATE)}>
                Бэлэн загвар оруулах
              </button>
            )}
            <Sources
              key={`docs-${pageId}`}
              pageId={pageId}
              onChange={(n) => {
                setDocs(n);
                if ((n > 0) !== (docs > 0)) refreshProblems();
              }}
            />
            <TestChat pageId={pageId} config={config} credits={data.creditsPerReply} />
            <details className="manual">
              <summary>Нэмэлт тохиргоо</summary>
              <label className="field">
                <span>Мэдэхгүй үед өгөх хариу</span>
                <textarea rows={2} value={config.aiFallback} onChange={(e) => set("aiFallback", e.target.value)} />
              </label>
              <label className="field">
                <span>AI-д өгөх нэмэлт заавар (заавал биш)</span>
                <textarea
                  rows={3}
                  maxLength={LIMITS.rules}
                  placeholder="Жишээ: Захиалга өгөхийг хүсвэл утасны дугаарыг нь асуу."
                  value={config.aiRules}
                  onChange={(e) => set("aiRules", e.target.value)}
                />
              </label>
            </details>
          </Feature>

          <Feature
            icon="chat"
            title="Сэтгэгдэлд хариулах"
            summary={config.commentEnabled ? (config.commentKeywords ? `Түлхүүр үг: ${config.commentKeywords}` : "Бүх сэтгэгдэлд хариулна") : "Сэтгэгдэл бичсэн хүнд чатаар мэдээлэл илгээнэ"}
            on={config.commentEnabled}
            onToggle={(v) => toggleFeature("comment", "commentEnabled", v)}
            open={open === "comment"}
            onOpen={() => toggle("comment")}
          >
                <label className="field">
                  <span>Ямар үг орсон сэтгэгдэлд хариулах вэ? (таслалаар; хоосон бол бүгдэд)</span>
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
          </Feature>

          <Feature
            icon="phone"
            title="Хүнтэй холбогдох товч"
            summary={config.operatorEnabled ? `«${config.operatorTitle}» дарвал бот ${config.handoffHours} цаг зогсоно` : "Үйлчлүүлэгч тантай шууд ярихыг хүсэх боломж"}
            on={config.operatorEnabled}
            onToggle={(v) => toggleFeature("operator", "operatorEnabled", v)}
            open={open === "operator"}
            onOpen={() => toggle("operator")}
          >
            <p className="muted small">Энэ товчийг дарсны дараа та өөрөө хариулна. Үйлчлүүлэгч цэсний товч дарвал бот буцаж асна.</p>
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
          </Feature>

          <Activity key={pageId} pageId={pageId} />

          <p className="bot-disconnect">
            <button type="button" className="link danger-text" onClick={disconnect}>
              «{page?.name}» хуудсыг салгах
            </button>
          </p>

          {dirty && (
            <section className="card bot-actions">
              <div className="row">
                <span className="small">Хадгалаагүй өөрчлөлт байна</span>
                <div className="spacer" />
                <button className="primary" onClick={save} disabled={busy !== ""}>
                  {busy === "save" ? "Хадгалж байна…" : "Хадгалах"}
                </button>
              </div>
            </section>
          )}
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
