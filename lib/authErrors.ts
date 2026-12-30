// What to tell the agent when connecting Facebook fails (?auth_error=<key>).
export const AUTH_ERRORS: Record<string, string> = {
  not_configured: "Facebook холболт бэлэн болоогүй байна. Админд хандана уу.",
  denied: "Та Facebook дээр зөвшөөрөл өгөөгүй тул холбогдсонгүй.",
  state: "Нэвтрэлт баталгаажсангүй (хугацаа дууссан байж магадгүй). Дахин оролдоно уу.",
  exchange:
    "Facebook-ээс токен авч чадсангүй. Дахин оролдоод болохгүй бол админд хандана уу.",
  facebook: "Facebook нэвтрэлтийн үед алдаа гарлаа. Дахин оролдоно уу.",
};
