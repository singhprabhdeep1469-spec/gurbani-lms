# Privacy & compliance notes

> **Not legal advice.** This file records the engineering choices and the open questions.
> A qualified person must review the privacy policy, terms, and any flow involving
> minors before public launch.

## Decisions in the code today

| Requirement | Where |
|---|---|
| Data minimisation: we store name, email and locale. No date of birth, phone or address. | `User` model |
| Consent recorded with document version, append-only | `ConsentRecord`; versions in `src/lib/legal.ts` |
| Re-consent when terms/privacy change | bump version in `src/lib/legal.ts` → users see `/welcome` again |
| Right of access / portability | `GET /api/account/export` (JSON, no auth tokens) |
| Right to erasure | `/account` → delete (cascades; recordings in storage: TODO at media increment) |
| Admin actions audited | `AuditLog` (role grants/revokes, deletions) |
| No passwords stored | magic link + OAuth only |
| Progress is private | streaks and Sehaj Paath are visible only to the learner; no leaderboards |
| Timezone stored (IANA name only, e.g. "Asia/Kolkata") | needed so "today" is the learner's today; included in export |
| Reflections are private | only the learner and the course's teacher (or a platform admin) can read them; other teachers cannot |
| Quiz answers are kept with each attempt | shown to the learner; included in export; retention period is open question 5 |
| Certificates are opt-in and show only what the learner chose | learner types the printed name and ticks a notice that name, course and date are visible to anyone with the link; no email or account id on the page or PDF; `/verify/*` is `noindex`; codes are random (~58 bits), not sequential |
| Revocation reasons are private | stored on the certificate and in `AuditLog`; the public page only says "revoked" and the date |
| No ads, no tracking scripts | none included; keep it that way |

## Age: why MVP self sign-up is 18+ (changed from the "adults and teens" default)

- **India DPDP Act 2023** defines a *child* as **under 18** and requires verifiable
  parental consent to process a child's data. India is one of our first markets.
- **GDPR Art. 8:** the digital age of consent is 13–16 depending on the EU member state.
  The **UK** sets it at 13.
- **COPPA (US):** under 13 requires verifiable parental consent.

Supporting teens 13–17 in the MVP would need parental consent in India and parts of
the EU anyway. So the MVP is **adults only** (self-declared at `/welcome`), and phase 2
adds parent-created child and teen accounts (`GuardianLink`, `PARENTAL` consent) once
a lawyer has reviewed that flow.

## Open questions for a qualified reviewer

1. Is self-declared 18+ enough for the MVP in each launch country, or is stronger age assurance needed?
2. Wording of the privacy policy and terms (`/legal/*` are placeholders).
3. Which verifiable-parental-consent method is acceptable under both DPDP rules and COPPA?
4. Data residency: is a single EU or US Postgres region acceptable for Indian users under DPDP's cross-border rules?
5. How long to keep learner recordings and quiz answers.
6. Certificates: the MVP asks for an explicit acknowledgement before a name is published at a verification URL (see the table above). A reviewer should confirm this is enough, and whether deleting an account (which deletes its certificates, so old links then say "no certificate") is the right behaviour, or whether a "withdraw certificate" option without deleting the account is needed.
