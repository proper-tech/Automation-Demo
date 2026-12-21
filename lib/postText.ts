// Turns a listing into Facebook post text. Pure template, no AI call, so it costs nothing to run.
// Shared by the dashboard (live preview), the poster page and the /api/listings/[id]/post feed.
import type { Listing } from "./listings";

export const DEAL_LABEL: Record<Listing["dealType"], string> = { sale: "Зарна", rent: "Түрээслүүлнэ" };
export const PROPERTY_LABEL: Record<Listing["propertyType"], string> = {
  apartment: "Орон сууц",
  house: "Хаус / байшин",
  land: "Газар",
  office: "Оффис",
  commercial: "Үйлчилгээний талбай",
};
const PROPERTY_TAG: Record<Listing["propertyType"], string> = {
  apartment: "#оронсууц",
  house: "#хаус",
  land: "#газар",
  office: "#оффис",
  commercial: "#үйлчилгээнийталбай",
};

// Plain words for agents. "ready" means the automation (n8n) will publish it on its next run.
export const STATUS_LABEL: Record<Listing["status"], string> = {
  draft: "Ноорог",
  ready: "Удахгүй нийтлэгдэнэ",
  posted: "Facebook-т гарсан",
  sold: "Зарагдсан / түрээслэгдсэн",
};

export function formatPrice(price: number | null, currency: string) {
  if (price === null) return "";
  const n = new Intl.NumberFormat("en-US").format(price);
  return currency === "MNT" ? `${n}₮` : currency === "USD" ? `$${n}` : `${n} ${currency}`;
}

export type PostFields = Pick<
  Listing,
  | "title"
  | "dealType"
  | "propertyType"
  | "price"
  | "currency"
  | "district"
  | "address"
  | "areaSqm"
  | "rooms"
  | "bathrooms"
  | "floor"
  | "yearBuilt"
  | "description"
  | "features"
  | "agentName"
  | "agentPhone"
>;

export function buildPostText(l: PostFields) {
  const head = `🏠 ${DEAL_LABEL[l.dealType].toUpperCase()}: ${l.title || PROPERTY_LABEL[l.propertyType]}`;
  const facts = [
    l.price !== null && `💰 Үнэ: ${formatPrice(l.price, l.currency)}${l.dealType === "rent" ? " / сар" : ""}`,
    (l.district || l.address) && `📍 Байршил: ${[l.district, l.address].filter(Boolean).join(", ")}`,
    l.areaSqm !== null && `📐 Талбай: ${l.areaSqm} м²`,
    l.rooms !== null && `🛏 Өрөө: ${l.rooms}`,
    l.bathrooms !== null && `🛁 Угаалгын өрөө: ${l.bathrooms}`,
    l.floor && `🏢 Давхар: ${l.floor}`,
    l.yearBuilt !== null && `📅 Ашиглалтад орсон: ${l.yearBuilt} он`,
  ].filter(Boolean);
  const features = l.features.length ? l.features.map((f) => `✅ ${f}`).join("\n") : "";
  const contact =
    l.agentName || l.agentPhone
      ? `📞 Холбоо барих: ${[l.agentName, l.agentPhone].filter(Boolean).join(" · ")}`
      : "";
  const tags = ["#үлхөдлөххөрөнгө", PROPERTY_TAG[l.propertyType]];
  if (l.district) tags.push(`#${l.district.replace(/[^\p{L}\p{N}_]/gu, "")}`);

  return [head, facts.join("\n"), l.description.trim(), features, contact, tags.join(" ")]
    .filter(Boolean)
    .join("\n\n");
}
