// Who runs this app, shown on the public Privacy, Terms and Data deletion pages.
// Set these in .env.local before submitting the app for Meta App Review.
export const OPERATOR_NAME = process.env.LEGAL_OPERATOR_NAME?.trim() || "Агент Про";
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL?.trim() || "";
export const LEGAL_UPDATED = "2026-12-18";
export const APP_NAME = "Агент Про (Agent Pro)";
