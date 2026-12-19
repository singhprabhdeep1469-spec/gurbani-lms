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
| Right to erasure | `/account` → delete: one transaction (`eraseAccount` in `src/server/account.ts`), rows cascade, voice files deleted from storage; teachers' courses as below |
| Admin actions audited | `AuditLog` (role grants/revokes, deletions) |
| No passwords stored | magic link + OAuth only |
| Progress is private | streaks and Sehaj Paath are visible only to the learner; no leaderboards |
| Timezone stored (IANA name only, e.g. "Asia/Kolkata") | needed so "today" is the learner's today; included in export |
| Reflections are private | only the learner and the course's teacher (or a platform admin) can read them; other teachers cannot |
| Quiz answers are kept with each attempt | shown to the learner; included in export; retention period is open question 5 |
| Certificates are opt-in and show only what the learner chose | learner types the printed name and ticks a notice that name, course and date are visible to anyone with the link; no email or account id on the page or PDF; `/verify/*` is `noindex`; codes are random (~58 bits), not sequential |
| Voice recordings stay on the device unless the learner sends them | recording, playback and compare run in the browser; nothing is uploaded until "Send to my teacher" |
| Separate, versioned notice before the first recording is sent | `ConsentRecord` kind `VOICE_RECORDING`, version in `src/lib/audio.ts`; says who hears it, 90-day deletion, never used for AI training |
| Recordings are private | only the learner, the course's teacher and platform admins can play them; others get 404; never cached publicly |
| Recordings expire | `AudioAsset.expiresAt` = 90 days; expired files are unplayable at once and deleted by the daily job (`npm run audio:purge` or `/api/cron/purge-audio`) |
| Learner can delete a recording; account deletion deletes files | "Delete my recording"; on account deletion the user's recordings are expired in the same transaction (unplayable at once), then the files are deleted; if that fails the daily job deletes them |
| Only the latest unanswered take is kept | sending a new take deletes earlier takes the teacher hasn't answered |
| Uploads are checked by content, not by the browser's claim | file signature check; size limits 2 MB (learner) and 5 MB (reference) |
| Revocation reasons are private | stored on the certificate and in `AuditLog`; the public page only says "revoked" and the date |
| No ads, no tracking scripts | none included; keep it that way |

## Decision: deleting a teacher's account (December 2026)

A course must have an owner, and the relation is `Restrict` on purpose: deleting a course
cascades to learners' progress, quiz answers, submissions and certificates, so it must never
happen as a side effect. Before this decision, a teacher who owned any course (or had
submitted one for review) could not delete their account at all.

**Options considered.** (a) Transfer published courses to a platform account and delete
drafts. (b) Refuse deletion until the teacher hands over or deletes their courses.
(b) makes erasure depend on work the teacher may not do, and the platform has no hand-over
flow, so we chose **(a)**:

| What | What happens |
|---|---|
| Courses learners use: published or archived, or with any enrolment or certificate (e.g. a published course under revision) | Ownership moves to the `system-former-teacher` account ("Former teacher", a reserved `.invalid` address that can never sign in; created by the seed, or on first use). Learners keep access, progress and certificates. Their review history moves with them. |
| Other courses (drafts, courses in review, nobody enrolled) | Deleted. |
| Reference recordings the teacher uploaded, used by a kept course | Keep playing. The reciter name is replaced by "a former teacher", on the recording and in the lesson ("Recorded by a former teacher"). The uploader link is cleared. |
| Reference recordings not used by a kept course; the teacher's own learner recordings | Expired at once and deleted from storage. |
| Feedback the teacher wrote on learners' work | Kept (it is part of the learner's data); the reviewer link is cleared. |
| Audit log | One `account.delete` entry (no actor, the deleted user's id) listing transferred and deleted course ids, written in the same transaction as the deletion, so it never records a deletion that did not happen. |

The account page tells a teacher this before they confirm.

**Known limits, for the reviewer:**
- The name is removed only where the app stores it. If the teacher wrote their name inside
  lesson text, it stays; the account page tells them to edit it first.
- The teacher's *voice* stays in kept reference recordings. We rely on the teacher having
  published the course for learners to use (and on the terms' content licence, still a
  placeholder: open question 2). Should a teacher be able to ask for their recordings to be
  removed from published courses too (the block then has no reference recording)?
- The reciter name is always replaced, even when the reciter was someone else who gave
  permission and may want credit. A platform admin can upload the recording again with the
  right name.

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
7. Voice recordings: is a recording of someone reading aloud "biometric" data anywhere we operate? We never use it to identify people, which under GDPR keeps it out of the special categories, but this should be confirmed for India (DPDP) and the US states with biometric laws (e.g. Illinois BIPA). Is 90 days the right retention period?
8. Teacher erasure (see the decision above): is keeping a deleted teacher's published courses and voice, without their name, acceptable under Art. 17(3) / DPDP, given the course is the platform's teaching content that learners rely on?
