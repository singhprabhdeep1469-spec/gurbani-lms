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
| Right to erasure | `/account` → delete (`src/server/account.ts`). Personal rows cascade; recording files are deleted from storage. A teacher's never-published courses are deleted unless learners are enrolled in them or hold certificates for them (a published course under revision). Courses that were ever published, or have learners, stay for their learners with the owner cleared (no name or account link); the reciter name is removed from the teacher's reference recordings in them, which keep playing. The page lists both kinds of course before the person confirms |
| Admin actions audited | `AuditLog` (role grants/revokes, deletions) |
| No passwords stored | magic link + OAuth only |
| Progress is private | streaks, Sehaj Paath and practice are visible only to the learner; no leaderboards |
| Course teacher sees progress in their course only | `/teach/courses/<id>/learners`, for the course owner and platform admins: lesson completions, best quiz scores, certificate yes/no. Learners are told on the course page and lesson pages. Listed alphabetically, never ranked; emails masked |
| Timezone stored (IANA name only, e.g. "Asia/Kolkata") | needed so "today" is the learner's today; included in export |
| Reflections are private | only the learner and the course's teacher (or a platform admin) can read them; other teachers cannot |
| Quiz answers are kept with each attempt | shown to the learner; included in export; retention period is open question 5 |
| Certificates are opt-in and show only what the learner chose | learner types the printed name and ticks a notice that name, course and date are visible to anyone with the link; no email or account id on the page or PDF; `/verify/*` is `noindex`; codes are random (~58 bits), not sequential |
| Voice recordings stay on the device unless the learner sends them | recording, playback and compare run in the browser; nothing is uploaded until "Send to my teacher" |
| Separate, versioned notice before the first recording is sent | `ConsentRecord` kind `VOICE_RECORDING`, version in `src/lib/audio.ts`; says who hears it, 90-day deletion, never used for AI training |
| Recordings are private | only the learner, the course's teacher and platform admins can play them; others get 404; never cached publicly |
| Recordings expire | `AudioAsset.expiresAt` = 90 days; expired files are unplayable at once and deleted by the daily job (`npm run audio:purge` or `/api/cron/purge-audio`) |
| Learner can delete a recording; account deletion deletes files | "Delete my recording"; `deleteUserRecordings` runs before the account row is deleted |
| Only the latest unanswered take is kept | sending a new take deletes earlier takes the teacher hasn't answered |
| Uploads are checked by content, not by the browser's claim | file signature check; size limits 2 MB (learner) and 4 MB (reference) |
| Revocation reasons are private | stored on the certificate and in `AuditLog`; the public page only says "revoked" and the date |
| Language choice is a preference cookie | `lang` cookie (1 year, first-party, holds only `en` or `pa`); also stored as the account's locale. Set only when the person picks a language or opens a `/pa/` link |
| Offline copies are opt-in and expire | nothing is stored on the device until the learner presses "Save for offline"; copies expire after 30 days; "Remove from this device" deletes them |
| Offline copies respect source licences | the save is refused unless every source shown in the course allows offline storage (`ContentSource.allowOffline`) |
| Device data is cleared when the account changes | sign-out deletes saved pages and the progress queue (after trying to send it, with a warning if it can't); a different or signed-out account on the next visit also clears them. Device data is tagged with a one-way key derived from the account, never the account id |
| Offline progress goes only to the account that made it | each queued update carries that key and is sent only while the same person is signed in |
| Third-party video only on request | YouTube/Vimeo players load only after "Load video", with a notice that the site may set cookies; YouTube uses the privacy-enhanced domain |
| Take-down reasons are private | stored only in `AuditLog`; shown to platform admins on `/admin/courses`; learners and owners see only that the course is unavailable |
| Course owners are told about decisions on their course | transactional email (no opt-out needed, no marketing) when a reviewer approves or requests changes, and when an admin takes the course down or puts it back. Sent in the owner's saved language; contains the course title, a link and the reviewer's notes or the admin's optional message, never the private take-down reason. Nothing is sent for courses with no owner or for a person's own action. Sent through the mail provider (`src/server/notify.ts`), best effort |
| Taken-down courses leave devices | saved offline copies are deleted when the device next checks in (at most hourly, online); the same check removes copies whose source licence no longer allows offline storage |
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
7. Voice recordings: is a recording of someone reading aloud "biometric" data anywhere we operate? We never use it to identify people, which under GDPR keeps it out of the special categories, but this should be confirmed for India (DPDP) and the US states with biometric laws (e.g. Illinois BIPA). Is 90 days the right retention period?
8. Cookies: the only non-essential-looking cookie is `lang` (language preference the person chose). We treat it as strictly necessary to provide the service they asked for, so there is no cookie banner. A reviewer should confirm this under UK PECR / the EU ePrivacy rules, and confirm that loading a YouTube or Vimeo player after a click-through notice is enough.
9. Shared devices: lessons saved for offline use stay readable on the device for up to 30 days until the person signs out or removes them. They contain the course and that person's lesson-completion ticks, nothing else. Is the notice on the save button enough, or should saving warn about shared devices?
10. A teacher who deletes their account: their published courses stay for learners, with their name and account removed, because learners' progress and certificates depend on them. The course text they wrote and any reference recording of their own voice in those courses also stay (the reciter name shown with the recording is removed; a name typed inside lesson text is not). Is keeping that authored content (and especially the voice recording) defensible under GDPR Art. 17(3) / legitimate interest and DPDP, or should deletion also remove their reference recordings, or offer the choice? Today the account page tells them which courses stay and to ask an admin first if they want one taken down. **Decision (19 Dec 2026, project owner): keep them for now**, pending this review.
11. Teacher progress view: learners are told in a line of text that the course teacher sees their lesson completions and quiz scores. Is that notice enough (it should also go in the privacy policy), and is masking learners' emails right, or do teachers have a legitimate need to contact learners directly? **Decision (19 Dec 2026, project owner): keep emails masked.**
12. Course owners are emailed when a reviewer approves or requests changes, and when an admin takes their course down or puts it back. These are treated as service (transactional) emails with no opt-out, because they are about the owner's own course and contain no marketing. Is that right under UK/EU PECR and GDPR (and CASL in Canada), and should the privacy policy list them? **Decision (19 Dec 2026, project owner): keep them as service emails**, pending this review.
13. Hosting region for the pilot (learners in India, the UK, Canada and the US). The deployment plan proposes Frankfurt, Germany for the app, database and recordings, with the email provider (Resend) as a further processor. Questions: (a) is an EU region the right choice, or should it be the UK, India or elsewhere; (b) what must the privacy policy say about cross-border transfers for each market (UK GDPR, DPDP Act 2023 and its rules, PIPEDA and Quebec Law 25, US state laws); (c) are the hosting providers' standard data processing agreements enough, and does anything need signing before launch? **Status (19 Dec 2026, project owner): waiting for the legal reviewer.** Don't create the production database or bucket until this is answered: the region can't be changed later without moving the data.
