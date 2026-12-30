"use client";

import { useEffect, useState } from "react";
import { Icon } from "../Icon";
import { Loading } from "../Loading";

type Setup = {
  configured: boolean;
  admin: {
    redirectUri: string;
    scopes: string[];
    webhookUrl: string;
    verifyTokenSet: boolean;
    isPublic: boolean;
    providers: { gemini: boolean; anthropic: boolean };
    contactSet: boolean;
  };
};

// Admins only: is every outside service connected, and the addresses Meta asks for.
export default function SystemPage() {
  const [s, setS] = useState<Setup | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    fetch("/api/auth/config", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok || !d.admin) throw new Error(d.error || "Ачаалж чадсангүй. Хуудсаа дахин нээнэ үү.");
        setS(d);
      })
      .catch((e) => setErr((e as Error).message));
  }, []);

  if (!s) return err ? <div className="page narrow"><p className="note err-note">{err}</p></div> : <Loading rows={2} narrow />;

  const a = s.admin;
  const ai = [a.providers.gemini && "Gemini", a.providers.anthropic && "Claude"].filter(Boolean).join(", ");
  const checks: { ok: boolean; title: string; good: string; fix: React.ReactNode }[] = [
    { ok: s.configured, title: "Facebook нэвтрэлт", good: "Агентууд хуудсаа холбож чадна.", fix: <><code>FB_APP_ID</code>, <code>FB_APP_SECRET</code> тохируулна.</> },
    { ok: a.isPublic, title: "Сайтын хаяг", good: "Facebook энэ сайтад хүрч чадна.", fix: "Апп локал хаяг дээр ажиллаж байна. Чатбот зөвхөн байршуулсан сайт дээр ажиллана." },
    { ok: a.verifyTokenSet, title: "Webhook-ийн Verify token", good: "Тохируулсан.", fix: <><code>FB_VERIFY_TOKEN</code> тохируулна. Meta дээр яг ижил утгыг бичнэ.</> },
    { ok: !!ai, title: "Агент Про AI", good: `${ai} ашиглаж байна.`, fix: <><code>GEMINI_API_KEY</code> эсвэл <code>ANTHROPIC_API_KEY</code> тохируулна. Эсвэл агент бүр өөрийн түлхүүрээ оруулна.</> },
    { ok: a.contactSet, title: "Холбоо барих имэйл", good: "Нууцлалын бодлогод харагдаж байна.", fix: <><code>CONTACT_EMAIL</code> тохируулна.</> },
  ];
  const missing = checks.filter((c) => !c.ok).length;

  const copyRow = (id: string, text: string) => (
    <div className="copy">
      <code>{text}</code>
      <button
        className="ghost"
        onClick={() => navigator.clipboard?.writeText(text).then(() => {
          setCopied(id);
          setTimeout(() => setCopied(""), 1500);
        })}
      >
        {copied === id ? "Хуулсан" : "Хуулах"}
      </button>
    </div>
  );

  return (
    <div className="page admin-cols">
      <header className="page-head">
        <div>
          <h1>Систем</h1>
          <p className="muted">{missing ? `${missing} тохиргоо дутуу байна.` : "Бүх тохиргоо бэлэн."}</p>
        </div>
      </header>

      <section className="card admin-main">
        <h2>Төлөв</h2>
        <ul className="agent-rows">
          {checks.map((c) => (
            <li key={c.title}>
              <div><strong>{c.title}</strong><span className="muted">{c.ok ? c.good : c.fix}</span></div>
              <span className={c.ok ? "sys-state ok" : "sys-state err"}><Icon name={c.ok ? "check" : "alert"} size={16} /> {c.ok ? "Бэлэн" : "Дутуу"}</span>
            </li>
          ))}
        </ul>
        {missing > 0 && <p className="muted small">Хувьсагчдыг Vercel → Settings → Environment Variables дээр нэмээд Redeploy хийнэ.</p>}
      </section>

      <section className="card admin-side">
        <h2>Meta дээр бүртгүүлэх хаягууд</h2>
        <p><strong>Facebook Login → Settings → Valid OAuth Redirect URIs</strong></p>
        {copyRow("redirect", a.redirectUri)}
        <p><strong>Webhooks → Page → Callback URL</strong></p>
        {copyRow("webhook", a.webhookUrl)}
        <p className="muted small">
          Webhooks дээр <code>messages</code>, <code>messaging_postbacks</code>, <code>feed</code> гурвыг Subscribe болгоно.
        </p>
        <p className="muted small">Нэвтрэх үед авах эрхүүд: {a.scopes.map((x) => <code key={x}>{x} </code>)}</p>
        <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta апп нээх</a>
      </section>
    </div>
  );
}
