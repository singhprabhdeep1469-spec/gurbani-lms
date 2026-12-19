/**
 * Current versions of the documents users must accept. Bump a version when the text
 * changes materially: every user is then asked to accept again on their next visit.
 * The documents themselves live in src/app/(public)/legal/ and MUST be reviewed by a
 * qualified person before public launch (see docs/COMPLIANCE.md).
 */
export const TERMS_VERSION = "terms-2026-12-draft";
export const PRIVACY_VERSION = "privacy-2026-12-draft";

/** MVP: self sign-up is for adults only (see docs/COMPLIANCE.md — India DPDP treats under-18s as children). */
export const MIN_SELF_SIGNUP_AGE = 18;
