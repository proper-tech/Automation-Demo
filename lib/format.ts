// Display helpers shared by the dashboard pages (client-safe).

// 1 250 000 000 → "1,25 тэрбум ₮", 450 000 000 → "450 сая ₮"
export function moneyShort(n: number | null | undefined, currency = "MNT") {
  if (n === null || n === undefined) return "—";
  const sign = currency === "USD" ? "$" : "₮";
  const r = (x: number) => String(Math.round(x * 100) / 100).replace(".", ",");
  if (n >= 1e9) return `${r(n / 1e9)} тэрбум ${sign}`;
  if (n >= 1e6) return `${r(n / 1e6)} сая ${sign}`;
  if (n >= 1e3) return `${r(n / 1e3)} мянга ${sign}`;
  return `${Math.round(n)} ${sign}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function timeOf(iso: string) {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const WEEKDAYS = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(d) - start(today)) / 86_400_000);
  if (diff === 0) return "Өнөөдөр";
  if (diff === 1) return "Маргааш";
  if (diff === -1) return "Өчигдөр";
  return `${d.getMonth() + 1}-р сарын ${d.getDate()}, ${WEEKDAYS[d.getDay()]}`;
}

export function dateTime(iso: string) {
  return `${dayLabel(iso)} ${timeOf(iso)}`;
}

// ISO → value for <input type="datetime-local"> in the user's time zone
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// <input type="datetime-local"> value → ISO (or "" when empty)
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : "");

export function inDays(days: number, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}
