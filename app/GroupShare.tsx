"use client";

import { useEffect, useState } from "react";

// Semi-automatic sharing to Facebook groups.
// Meta removed the Groups API in April 2024, so the app cannot post to groups itself.
// Instead it keeps a list of groups, copies the text and opens each group — the user pastes and posts.

type Group = { id: string; name: string; url: string };

const GROUPS_KEY = "fbpp.groups";

function normalizeGroupUrl(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;
  if (/^\d+$/.test(value) || /^[\w.-]+$/.test(value)) value = `https://www.facebook.com/groups/${value}`;
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const u = new URL(value);
    if (!/(^|\.)facebook\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/groups\/([^/]+)/);
    if (!m) return null;
    return `https://www.facebook.com/groups/${m[1]}`;
  } catch {
    return null;
  }
}

export default function GroupShare({ initialText }: { initialText: string }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(GROUPS_KEY);
      if (saved) setGroups(JSON.parse(saved));
    } catch {
      /* storage unavailable */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(GROUPS_KEY, JSON.stringify(groups));
    } catch {
      /* ignore */
    }
  }, [groups, loaded]);

  // A freshly published Page post becomes the text to share, and progress starts over.
  useEffect(() => {
    if (initialText) {
      setText(initialText);
      setDone([]);
    }
  }, [initialText]);

  function addGroup() {
    const normalized = normalizeGroupUrl(url);
    if (!normalized) {
      setMsg({ ok: false, text: "Группын линк буруу байна. Жишээ: https://www.facebook.com/groups/123456789" });
      return;
    }
    if (groups.some((g) => g.url === normalized)) {
      setMsg({ ok: false, text: "Энэ групп аль хэдийн жагсаалтад байна" });
      return;
    }
    const label = name.trim() || normalized.split("/").pop() || "Групп";
    setGroups((g) => [...g, { id: crypto.randomUUID(), name: label, url: normalized }]);
    setName("");
    setUrl("");
    setMsg(null);
  }

  async function shareTo(group: Group) {
    if (!text.trim()) {
      setMsg({ ok: false, text: "Хуваалцах текстээ бичнэ үү" });
      return;
    }
    // Open first so the browser treats it as a direct result of the click.
    window.open(group.url, "_blank", "noopener,noreferrer");
    try {
      await navigator.clipboard.writeText(text);
      setMsg({ ok: true, text: `"${group.name}" нээгдлээ. Текст хуулагдсан — групп дээр paste хийгээд Post дарна уу.` });
    } catch {
      setMsg({ ok: false, text: "Текстийг автоматаар хуулж чадсангүй. Доорх текстээ гараар хуулна уу." });
    }
    setDone((d) => (d.includes(group.id) ? d : [...d, group.id]));
  }

  const next = groups.find((g) => !done.includes(g.id));

  return (
    <section className="card">
      <h2>
        <span className="step">5</span> Группүүдэд хуваалцах
        {groups.length > 0 && (
          <span className="count">
            {done.length}/{groups.length} хийсэн
          </span>
        )}
      </h2>
      <p className="muted small">
        Facebook групп руу автоматаар пост хийх боломжийг хаасан тул энд хагас автомат ажиллана: товч дарахад текст
        хуулагдаж групп нээгдэнэ, та paste хийгээд Post дарна.
      </p>

      <textarea
        rows={4}
        placeholder="Группүүдэд хуваалцах текст (Page дээр пост хийхэд автоматаар бөглөгдөнө)"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      {groups.length > 0 && (
        <>
          <div className="row">
            <button className="primary" onClick={() => next && shareTo(next)} disabled={!next}>
              {next ? `Дараагийн групп: ${next.name}` : "Бүх группэд хийсэн ✓"}
            </button>
            {done.length > 0 && (
              <button className="link" onClick={() => setDone([])}>
                Дахин эхлүүлэх
              </button>
            )}
          </div>
          <ul className="groups">
            {groups.map((g) => {
              const isDone = done.includes(g.id);
              return (
                <li key={g.id} className={isDone ? "done" : ""}>
                  <span className="tick">{isDone ? "✓" : ""}</span>
                  <div className="sinfo">
                    <strong>{g.name}</strong>
                    <span className="muted small">{g.url.replace("https://www.", "")}</span>
                  </div>
                  <button className="ghost" onClick={() => shareTo(g)}>
                    {isDone ? "Дахин нээх" : "Хуулаад нээх"}
                  </button>
                  <button
                    className="danger"
                    title="Жагсаалтаас хасах"
                    onClick={() => {
                      setGroups((list) => list.filter((x) => x.id !== g.id));
                      setDone((d) => d.filter((x) => x !== g.id));
                    }}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}

      <div className="addgroup">
        <input type="text" placeholder="Группын нэр" value={name} onChange={(e) => setName(e.target.value)} />
        <input
          type="text"
          placeholder="Группын линк — facebook.com/groups/..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addGroup()}
        />
        <button onClick={addGroup} disabled={!url.trim()}>
          Нэмэх
        </button>
      </div>
      <p className="muted small">
        Зөвлөмж: нэг дор олон группэд яг ижил текст тавихаас зайлсхийж, групп хооронд хэдэн минутын зай аваарай —
        Facebook үүнийг спам гэж үзэж болно.
      </p>
    </section>
  );
}
