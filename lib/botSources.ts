// Documents an agent attaches to a Page's chatbot: uploaded files, or links to Google Docs, Sheets and Slides.
// Only the text is stored (table bot_sources). Google links are read again when their copy gets old,
// so editing the document is enough to update the bot.
import crypto from "crypto";
import { LIMITS } from "./botConfig";
import { query, Row } from "./db";

export type Source = { id: string; kind: "file" | "google"; title: string; url: string | null; chars: number; cut: boolean; error: string | null };
export class SourceError extends Error {}

const REFRESH_AFTER_MIN = 15;
const GOOGLE = (process.env.GOOGLE_DOCS_URL || "https://docs.google.com").replace(/\/$/, ""); // override: tests only
const NOT_SHARED =
  "Google файл нээгдсэнгүй. Share → General access → «Anyone with the link» (Viewer) болгоод дахин оролдоно уу.";

const clean = (t: string) => t.replace(/\u0000/g, "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

const toSource = (r: Row): Source => ({
  id: r.id, kind: r.kind, title: r.title, url: r.url ?? null, chars: Number(r.chars),
  cut: Number(r.chars) > LIMITS.sourceText, error: r.error ?? null,
});

// ---- Reading text out of documents ----------------------------------------------

type Cell = string | number | boolean | Date | null | undefined;
const cell = (v: Cell) => (v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? "" : String(v).trim());

export async function fileText(name: string, buf: Buffer): Promise<string> {
  const ext = name.toLowerCase().split(".").pop();
  try {
    if (ext === "txt" || ext === "md" || ext === "csv") return clean(new TextDecoder("utf-8").decode(buf).replace(/^\uFEFF/, ""));
    if (ext === "docx") {
      const mammoth = (await import("mammoth")).default;
      return clean((await mammoth.extractRawText({ buffer: buf })).value);
    }
    if (ext === "pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const { text } = await extractText(await getDocumentProxy(new Uint8Array(buf)), { mergePages: false });
      return clean((text as string[]).join("\n\n"));
    }
    if (ext === "xlsx") {
      const { default: readXlsx } = await import("read-excel-file/node");
      const sheets = (await readXlsx(buf)) as unknown as { sheet: string; data: Cell[][] }[];
      return clean(
        sheets
          .map((s) => `${s.sheet}\n${s.data.map((r) => r.map(cell).join(" | ")).filter((l) => /[^\s|]/.test(l)).join("\n")}`)
          .join("\n\n"),
      );
    }
  } catch (e) {
    console.warn(`[sources] could not read a .${ext} file:`, e instanceof Error ? e.message : e);
    throw new SourceError("Файлыг уншиж чадсангүй. Нууц үгтэй эсвэл гэмтсэн эсэхийг шалгана уу.");
  }
  throw new SourceError("PDF, Word (.docx), Excel (.xlsx), CSV эсвэл текст файл оруулна уу.");
}

// Only the document id is taken from the link; the address we call is always Google's.
export function googleExport(link: string): { url: string; exportUrl: string; label: string } | null {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    return null;
  }
  if (u.hostname !== "docs.google.com") return null;
  const m = u.pathname.match(/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{20,100})(?:\/|$)/);
  if (!m || m[2] === "e") return null;
  const [, type, id] = m;
  const gid = (u.hash + u.search).match(/gid=(\d+)/)?.[1];
  const url = `https://docs.google.com/${type}/d/${id}/edit${type === "spreadsheets" && gid ? `#gid=${gid}` : ""}`;
  if (type === "document") return { url, exportUrl: `${GOOGLE}/document/d/${id}/export?format=txt`, label: "Google Docs" };
  if (type === "presentation") return { url, exportUrl: `${GOOGLE}/presentation/d/${id}/export/txt`, label: "Google Slides" };
  return { url, exportUrl: `${GOOGLE}/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ""}`, label: "Google Sheets" };
}

async function readGoogle(link: string, timeoutMs: number): Promise<{ title: string; text: string }> {
  const g = googleExport(link);
  if (!g) throw new SourceError("Google Docs, Sheets эсвэл Slides-ийн холбоосыг бүтнээр нь тавина уу.");
  let res: Response;
  try {
    res = await fetch(g.exportUrl, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new SourceError("Google-тэй холбогдож чадсангүй. Дахин оролдоно уу.");
  }
  // A private document answers with a sign-in web page instead of the text.
  if (!res.ok || (res.headers.get("content-type") ?? "").includes("text/html")) throw new SourceError(NOT_SHARED);
  const name = /filename\*=UTF-8''([^;]+)/i.exec(res.headers.get("content-disposition") ?? "")?.[1];
  let title = g.label;
  if (name) {
    try {
      title = decodeURIComponent(name).replace(/\.(txt|csv)$/i, "").slice(0, 120) || g.label;
    } catch {
      /* keep the label */
    }
  }
  return { title, text: clean((await res.text()).replace(/^\uFEFF/, "")) };
}

// ---- Stored sources -------------------------------------------------------------

export async function listSources(pageId: string): Promise<Source[]> {
  const rows = await query(`SELECT id, kind, title, url, chars, error FROM bot_sources WHERE page_id = $1 ORDER BY created_at, id`, [pageId]);
  return rows.map(toSource);
}

export async function hasSources(pageId: string) {
  return (await query(`SELECT 1 FROM bot_sources WHERE page_id = $1 LIMIT 1`, [pageId])).length > 0;
}

async function add(pageId: string, kind: Source["kind"], title: string, url: string | null, text: string) {
  if (!text) throw new SourceError("Файлаас текст олдсонгүй. Скан хийсэн зураг бол текстийг нь хуулж бичнэ үү.");
  const existing = await listSources(pageId);
  if (url && existing.some((s) => s.url === url)) throw new SourceError("Энэ файл аль хэдийн холбогдсон байна.");
  if (existing.length >= LIMITS.sources) throw new SourceError(`Хамгийн ихдээ ${LIMITS.sources} файл хавсаргана.`);
  await query(
    `INSERT INTO bot_sources (id, page_id, kind, title, url, content, chars) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [crypto.randomUUID(), pageId, kind, title, url, text.slice(0, LIMITS.sourceText), text.length],
  );
}

export async function addFile(pageId: string, file: File) {
  if (file.size > LIMITS.sourceBytes) throw new SourceError("Файл 4MB-аас том байна.");
  await add(pageId, "file", file.name.slice(0, 120), null, await fileText(file.name, Buffer.from(await file.arrayBuffer())));
}

export async function addGoogle(pageId: string, link: string) {
  const { title, text } = await readGoogle(link, 15_000);
  await add(pageId, "google", title, googleExport(link)!.url, text);
}

export async function removeSource(pageId: string, id: string) {
  await query(`DELETE FROM bot_sources WHERE page_id = $1 AND id = $2`, [pageId, id]);
}

// Read a Google document again. On failure the last good copy stays in use and the reason is shown to the agent.
async function refresh(pageId: string, id: string, url: string, timeoutMs: number) {
  try {
    const { title, text } = await readGoogle(url, timeoutMs);
    if (!text) throw new SourceError("Google файл хоосон байна.");
    await query(
      `UPDATE bot_sources SET title = $3, content = $4, chars = $5, error = NULL, synced_at = now() WHERE page_id = $1 AND id = $2`,
      [pageId, id, title, text.slice(0, LIMITS.sourceText), text.length],
    );
  } catch (e) {
    await query(`UPDATE bot_sources SET error = $3, synced_at = now() WHERE page_id = $1 AND id = $2`, [
      pageId, id, e instanceof Error ? e.message.slice(0, 300) : "Алдаа",
    ]);
  }
}

export async function refreshAll(pageId: string) {
  const rows = await query(`SELECT id, url FROM bot_sources WHERE page_id = $1 AND kind = 'google'`, [pageId]);
  await Promise.all(rows.map((r) => refresh(pageId, r.id, r.url, 15_000)));
}

// Everything attached to the Page as one text for the AI, within a total limit.
export async function sourcesText(pageId: string): Promise<string> {
  const old = await query(
    `SELECT id, url FROM bot_sources WHERE page_id = $1 AND kind = 'google' AND synced_at < now() - ($2::text || ' minutes')::interval`,
    [pageId, String(REFRESH_AFTER_MIN)],
  );
  await Promise.all(old.map((r) => refresh(pageId, r.id, r.url, 5_000)));
  const rows = await query(`SELECT title, content FROM bot_sources WHERE page_id = $1 ORDER BY created_at, id`, [pageId]);
  let left = LIMITS.sourceText;
  const parts: string[] = [];
  for (const r of rows) {
    if (left <= 0) break;
    const text = String(r.content).slice(0, left);
    left -= text.length;
    parts.push(`[Файл: ${r.title}]\n${text}`);
  }
  return parts.join("\n\n");
}
