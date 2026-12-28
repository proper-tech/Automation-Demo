// Dates in the agent's own time zone. tz = minutes from the browser's getTimezoneOffset() (Mongolia: -480).
export const tzOf = (req: Request) => {
  const tz = Number(new URL(req.url).searchParams.get("tz") ?? 0);
  return Number.isFinite(tz) && Math.abs(tz) <= 900 ? tz : 0;
};

// "2026-12-23" as the agent's calendar shows it. slice(0, 7) is the month, slice(0, 4) the year.
export const localDay = (at: string | number, tz: number) => new Date(new Date(at).getTime() - tz * 60_000).toISOString().slice(0, 10);

// Whole calendar days between two "YYYY-MM-DD" keys.
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export const quarterOf = (day: string) => Math.ceil(Number(day.slice(5, 7)) / 3);

// Midnight of the agent's today, as a timestamp.
export function dayStartOf(tz: number) {
  const now = new Date(Date.now() - tz * 60_000);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + tz * 60_000;
}
