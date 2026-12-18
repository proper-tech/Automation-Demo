// Small helpers for cleaning up untrusted input. Data itself lives in PostgreSQL (see lib/db.ts).
export const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[\s,']/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function pick<T extends readonly string[]>(v: unknown, options: T, fallback: T[number]): T[number] {
  return options.includes(v as string) ? (v as T[number]) : fallback;
}
export function isoOrNull(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
