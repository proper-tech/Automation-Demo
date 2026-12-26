// Labels for client stages, needs and viewing statuses (client-safe).
export const STAGE_LABEL = {
  new: "Шинэ",
  contacted: "Холбогдсон",
  viewing: "Үзлэг хийж буй",
  offer: "Санал / тохиролцоо",
  won: "Гэрээ хийсэн",
  lost: "Болсонгүй",
} as const;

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
