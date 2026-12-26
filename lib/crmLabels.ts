// Labels for client stages, needs and viewing statuses (client-safe).
// Agents see four states. "viewing" and "offer" are from when there were six; those clients count as "contacted".
export const STAGE_LABEL = {
  new: "Шинэ",
  contacted: "Ярьж байгаа",
  viewing: "Ярьж байгаа",
  offer: "Ярьж байгаа",
  won: "Гэрээ хийсэн",
  lost: "Болсонгүй",
} as const;

export const STAGES = ["new", "contacted", "won", "lost"] as const;
export const shownStage = (s: keyof typeof STAGE_LABEL): (typeof STAGES)[number] => (s === "viewing" || s === "offer" ? "contacted" : s);

export const NEED_LABEL = {
  buy: "Худалдан авах",
  rent: "Түрээслэх",
  sell: "Зарах",
  let: "Түрээслүүлэх",
} as const;

export const VIEWING_LABEL = {
  scheduled: "Товлосон",
  done: "Болсон",
  cancelled: "Цуцалсан",
} as const;

export const SOURCES = ["Facebook", "Чатбот", "Утсаар", "Танил", "Зарын сайт", "Бусад"];
