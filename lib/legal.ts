// Who runs this service, shown on /privacy and /data-deletion.
// Set LEGAL_NAME and CONTACT_EMAIL in the environment; use the same company name as in Meta Business Verification.
export const POLICY_UPDATED = "2026-12-23";

export function legalInfo() {
  return {
    name: process.env.LEGAL_NAME?.trim() || "",
    email: process.env.CONTACT_EMAIL?.trim() || "",
  };
}
