"use client";

import { useEffect, useRef, useState } from "react";
import { LIMITS } from "@/lib/botConfig";
import { Icon } from "../Icon";
import { api, json } from "./api";

type Source = { id: string; kind: "file" | "google"; title: string; url: string | null; chars: number; cut: boolean; error: string | null };

// Documents the AI answers from, next to the typed text. Saved at once, separately from the other settings.
export function Sources({ pageId, onChange }: { pageId: string; onChange: (count: number) => void }) {
  const [list, setList] = useState<Source[] | null>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const report = useRef(onChange);
  report.current = onChange;

  useEffect(() => {
    let stale = false;
    api<{ sources: Source[] }>(`/api/bot/sources?pageId=${encodeURIComponent(pageId)}`)
      .then((r) => {
        if (stale) return;
        setList(r.sources);
        report.current(r.sources.length);
      })
      .catch((e) => !stale && setErr((e as Error).message));
    return () => {
      stale = true;
    };
  }, [pageId]);

  async function run(what: string, init: RequestInit) {
    setBusy(what);
    setErr("");
    try {
      const r = await api<{ sources: Source[] }>("/api/bot/sources", init);
      setList(r.sources);
      report.current(r.sources.length);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  }

  async function addFiles(files: FileList | null) {
    for (const f of Array.from(files ?? [])) {
      if (f.size > LIMITS.sourceBytes) return setErr(`${f.name}: 4MB-аас том байна.`);
      const fd = new FormData();
      fd.append("pageId", pageId);
      fd.append("file", f);
      if (!(await run("file", { method: "POST", body: fd }))) return;
    }
  }

  async function addLink() {
    if (link.trim() && (await run("link", json("POST", { pageId, url: link })))) setLink("");
  }

  const total = (list ?? []).reduce((n, s) => n + s.chars, 0);

  return (
    <div className="sources">
      <span className="bot-label">Файл, Google Docs хавсаргах</span>
      {list && list.length > 0 && (
        <ul className="source-list">
          {list.map((s) => (
            <li key={s.id}>
              <Icon name={s.kind === "google" ? "link" : "text"} />
              <div>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.title}
                  </a>
                ) : (
                  <span>{s.title}</span>
                )}
                {s.error ? (
                  <span className="err small">{s.error} Өмнөх хувилбараар хариулж байна.</span>
                ) : (
                  <span className="muted small">{s.chars.toLocaleString()} тэмдэгт</span>
                )}
              </div>
              <button type="button" className="link danger-text" onClick={() => run("del", json("DELETE", { pageId, id: s.id }))} disabled={busy !== ""}>
                Устгах
              </button>
            </li>
          ))}
        </ul>
      )}
      {total > LIMITS.sourceText && (
        <p className="err small">
          Файлууд нийт {total.toLocaleString()} тэмдэгт байна. AI эхний {LIMITS.sourceText.toLocaleString()}-ийг л уншина. Хэрэггүй хэсгийг хасна уу.
        </p>
      )}

      <div
        className={over ? "source-drop over" : "source-drop"}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <button type="button" className="ghost" onClick={() => input.current?.click()} disabled={busy !== ""}>
          {busy === "file" ? "Уншиж байна…" : "Файл сонгох"}
        </button>
        <span className="muted small">PDF, Word, Excel, CSV, текст · 4MB хүртэл</span>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept=".pdf,.docx,.xlsx,.csv,.txt,.md"
          onChange={(e) => {
            addFiles(e.target.files).finally(() => {
              if (input.current) input.current.value = "";
            });
          }}
        />
      </div>

      <div className="key-row">
        <input
          type="url"
          placeholder="Google Docs, Sheets, Slides-ийн холбоос"
          aria-label="Google файлын холбоос"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addLink();
            }
          }}
        />
        <button type="button" className="ghost" onClick={addLink} disabled={busy !== "" || !link.trim()}>
          {busy === "link" ? "Уншиж байна…" : "Нэмэх"}
        </button>
      </div>
      <p className="muted small">
        Google файлаа Share → «Anyone with the link» болгоно. Файлаа засахад бот 15 минутын дотор шинэчилнэ.
        {list?.some((s) => s.kind === "google") && (
          <>
            {" "}
            <button type="button" className="link" onClick={() => run("sync", json("PATCH", { pageId }))} disabled={busy !== ""}>
              {busy === "sync" ? "Шинэчилж байна…" : "Одоо шинэчлэх"}
            </button>
          </>
        )}
      </p>
      {err && <p className="err small">{err}</p>}
    </div>
  );
}
