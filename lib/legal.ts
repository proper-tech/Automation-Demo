// Who runs this service, shown on /privacy and /data-deletion.
// Set LEGAL_NAME and CONTACT_EMAIL in the environment; use the same company name as in Meta Business Verification.
export const POLICY_UPDATED = "2026-12-26";

export function legalInfo() {
  return {
    name: process.env.LEGAL_NAME?.trim() || "",
    email: process.env.CONTACT_EMAIL?.trim() || "",
  };
}

// How to reach us, shown on /signup and /forgot. Empty values are left out of the page.
export function contactInfo() {
  const facebook = process.env.CONTACT_FACEBOOK?.trim() || "";
  return {
    phone: process.env.CONTACT_PHONE?.trim() || "",
    facebook: facebook.startsWith("https://") ? facebook : "",
    email: legalInfo().email,
  };
}
