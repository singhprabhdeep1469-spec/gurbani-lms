# Architecture

This is the design for the Gurbani LMS, based on the agreed defaults: about $0–50/month,
a pilot in about 3 months with one sangat (about 50 learners), English + Punjabi UI, a
volunteer team with intermediate TypeScript skills, a review panel of at least 2 people,
and adult-only self sign-up in the MVP.

## 1. Principles

1. **Gurbani is data that people never type.** Gurmukhi, transliterations and translations come
   in only through the importer, from a registered `ContentSource` whose licence a person
   has checked. Authors refer to lines by ID; they cannot paste scripture into a lesson.
2. **Every block says what it is.** Each lesson block has a `contentKind`: scripture,
   translation (whose?), commentary, or teaching. The UI shows that label.
3. **Two people for religious content.** A course is published only after a reviewer
   who is not its author approves it (`canReview()` in `src/lib/auth/rbac.ts`).
4. **One deployable app.** A single Next.js app (UI + server actions + route handlers) is
   easier for volunteers to run and cheaper to host than a separate NestJS API.
5. **Cheap, boring, replaceable.** Postgres for everything (including search at first);
   S3-compatible storage; no vendor-only features in the core.

## 2. System diagram

```mermaid
flowchart LR
  subgraph Client["Browser / PWA (any device)"]
    UI["Next.js React UI<br/>(server components + small client islands)"]
    SW["Service worker<br/>offline lessons, audio, progress outbox"]
    IDB[("IndexedDB<br/>queued progress ops")]
    UI <--> SW
    SW <--> IDB
  end

  subgraph App["Next.js app (Vercel or Fly.io)"]
    Proxy["proxy.ts<br/>optimistic auth redirect"]
    RSC["Pages & server actions<br/>requireUser / requirePermission"]
    API["Route handlers<br/>/api/auth, /api/account/export,<br/>/api/sync, /api/certificates/:code"]
    Auth["Better Auth<br/>magic link · Google · Apple"]
    RBAC["RBAC (pure)<br/>src/lib/auth/rbac.ts"]
    Importer["Gurbani importer<br/>(verifies source + checksum)"]
  end

  subgraph Data["Managed services"]
    PG[("PostgreSQL<br/>Neon / Supabase<br/>+ full-text & first-letter index")]
    R2[("Object storage<br/>Cloudflare R2<br/>Opus/AAC audio, HLS video")]
    CDN["Cloudflare CDN"]
    Mail["Email (Resend)"]
  end

  BaniDB["BaniDB API<br/>(Khalis Foundation)"]

  UI -->|HTTPS| Proxy --> RSC
  UI --> API
  RSC --> Auth --> PG
  RSC --> RBAC
  RSC --> PG
  API --> PG
  Importer -->|"scheduled / admin-run"| BaniDB
  Importer --> PG
  Auth --> Mail
  UI -->|media| CDN --> R2
```

**Why the importer copies text instead of calling BaniDB on every page view:** it pins
exactly which text learners saw (checksum + fetch date), keeps working if the API is
slow, and keeps page views off a free community API. Whether we may *store* and
*cache offline* depends on BaniDB's terms. That is recorded per source in
`ContentSource.allowOffline`, which the offline-save API enforces (see
[CONTENT_SOURCING.md](CONTENT_SOURCING.md)).

## 3. Tech stack and why

| Concern | Choice | Why / alternative considered |
|---|---|---|
| Web framework | **Next.js 16 (App Router) + TypeScript** | One codebase for SSR pages (fast on low-end phones), server actions, and API routes. Cache Components give static shells for public lessons. |
| Styling | **Tailwind CSS 4** | Fast for volunteers; design tokens in `globals.css` handle dark mode and font scaling. |
| Backend shape | **Next.js server actions + route handlers** (not NestJS) | A small volunteer team gains little from a second service. If a mobile app needs a public API later, route handlers become that API. |
| Database | **PostgreSQL + Prisma 7** | Relational data (courses, progress, roles) with strong typing. Prisma 7 uses the `pg` driver adapter, so it works with any managed Postgres. |
| Auth | **Better Auth** (magic link + Google + Apple) | Self-hosted, stores users in our own Postgres (data export and delete stay simple), stable 1.x release. Auth.js v5 is still beta; Clerk/Auth0 would put user data with a third party and cost money as we grow. |
| RBAC | Own `RoleAssignment` table + pure `can()` | Roles can be scoped to a sangat. All checks live in one tested file. |
| Search | **Postgres FTS + `firstLetters` index** to start | Enough for one Granth (about 60k lines). Move to Meilisearch only if latency requires it. |
| Media | **Cloudflare R2 + CDN** | No egress fees, which matters for audio-heavy learning. Audio as Opus (with AAC fallback for older iOS). Video as HLS when needed, or YouTube/Vimeo unlisted for teachers' recordings. |
| Email | Resend (any SMTP works) | Generous free tier; swappable in `src/server/mail.ts`. |
| Offline | Hand-written service worker (`public/sw.js`) + IndexedDB outbox | No library: about 120 lines we can read. Pages are network-first; only courses a learner saves are stored, and only if every shown source has `allowOffline`. Progress ops carry a `clientOpId` so replays are idempotent. |
| i18n | String catalogs in `src/i18n/messages/*`, `[lang]` root segment | The proxy rewrites each address to `/{lang}/…` from the `lang` cookie or browser language, so addresses stay the same in every language and pages stay cacheable per language. Missing translations fall back to English. No library: plurals are avoided in wording for now (see [TRANSLATING.md](TRANSLATING.md)). |
| Tests | Vitest (unit) + Playwright (e2e) | Playwright drives the real magic-link flow via a dev mailbox. |
| CI | GitHub Actions | Lint, typecheck, unit, build, e2e against a Postgres service. |
| Hosting | Vercel Hobby **or** Fly.io + Neon free tier + R2 | About $0–20/month at pilot scale. For a non-profit, Vercel's Hobby tier is non-commercial use only, so check its terms (Fly.io avoids the question). |
| Payments | Later: Stripe + Razorpay for **donations only** | Core learning is never paywalled. |

## 4. Data model (summary)

The full schema with comments is in [`prisma/schema.prisma`](../prisma/schema.prisma).

```mermaid
erDiagram
  User ||--o{ RoleAssignment : has
  Sangat ||--o{ RoleAssignment : scopes
  User ||--o{ ConsentRecord : gives
  ContentSource ||--o{ GurbaniLine : provides
  GurbaniShabad ||--o{ GurbaniLine : contains
  GurbaniLine ||--o{ GurbaniTranslation : "translated by"
  GurbaniLine ||--o{ GurbaniTransliteration : "transliterated"
  GurbaniLine ||--o{ LineAudio : "reference audio"
  Course ||--o{ Module : has
  Module ||--o{ Lesson : has
  Lesson ||--o{ LessonBlock : "made of"
  LessonBlock ||--o{ QuizQuestion : "quiz"
  LessonBlock }o..o{ GurbaniLine : "SHABAD block refers to lineIds"
  Course ||--o{ ReviewRequest : "reviewed via"
  User ||--o{ Enrollment : "enrols"
  User ||--o{ LessonProgress : tracks
  User ||--o{ QuizAttempt : makes
  User ||--o{ Submission : "reflection / recitation"
  Course ||--o{ VocabCard : "vocab"
  VocabCard ||--o{ VocabReviewState : "SM-2 per user"
  User ||--o{ SehajPaath : reads
  SehajPaath ||--o{ SehajPaathReading : "Ang read"
  User ||--o{ Certificate : earns
```

Points to notice:

- `LessonBlock.data` for a SHABAD block is `{ lineIds: [...] }`. It never holds text.
- `VocabCard` stores `lineId + wordIndex`, so the word is always read from the sourced line.
- `ContentSource.licenseStatus` must be `VERIFIED_ALLOWED` before learners see anything from it.
- Learner audio has `expiresAt` (data minimisation). `ConsentRecord` is append-only.

**Phase 2 tables** (added in their own migrations): `GuardianLink` + parental consent,
`LiveSession` / `Attendance`, `Thread` / `Post` / `Report` / `UserBlock`,
`HukamnamaCache`, `Donation`.

## 5. Folder structure

```
gurbani-lms/
├─ prisma/
│  ├─ schema.prisma            # the whole data model, commented
│  ├─ migrations/              # generated by `prisma migrate dev`
│  └─ seed/                    # (increment 3) sample course; fetches text via importer
├─ scripts/
│  └─ grant-role.ts            # bootstrap first admin from CLI
├─ src/
│  ├─ app/
│  │  ├─ (public)/             # landing, sign-in, legal, certificate verification
│  │  ├─ (app)/                # signed-in: welcome, dashboard, account, learn, teach, admin
│  │  └─ api/                  # auth, account export, (later) sync, certificates
│  ├─ components/              # shared UI (header, Gurbani viewer, audio player…)
│  ├─ i18n/messages/           # UI string catalogs (never Gurbani)
│  ├─ lib/                     # pure, framework-free logic — unit tested
│  │  ├─ auth/rbac.ts
│  │  └─ (later) srs.ts, blocks.ts, timezones.ts
│  ├─ server/                  # server-only: db, auth, mail, session, gurbani importer
│  ├─ generated/prisma/        # generated client (git-ignored)
│  └─ proxy.ts                 # optimistic auth redirect (Next 16 "proxy" = middleware)
├─ tests/
│  ├─ unit/                    # Vitest
│  └─ e2e/                     # Playwright
└─ docs/                       # architecture, compliance, content sourcing, guides
```

## 6. MVP scope vs later phases

### MVP (pilot, about 3 months)

| # | Increment | Done when |
|---|---|---|
| 1 | **Auth & roles** ✅ | Magic link + Google/Apple (when configured), 18+ & consent step, RBAC with sangat scope, admin role UI, audit log, data export & delete |
| 2 | **Course/lesson builder** ✅ | Teachers create course → modules → lessons → blocks; submit for review; reviewer (≠ author) approves |
| 3 | Gurbani viewer + importer | Licensed sources registered; Ang navigation, shabad view, layer toggles, first-letter search; seed course “Mool Mantar & Japji Sahib: Pauri 1–5” |
| 4 | **Student progress** ✅ | Enrol, lesson completion, private streak, Sehaj Paath Ang tracker |
| 5 | **Quizzes + spaced repetition** ✅ | MCQ, matching, reflections; SM-2 vocab review |
| 6 | **Gurmukhi audio practice** ✅ | Recitation block: text to read (teacher-typed Gurmukhi letters/words, or verified Gurbani line ids), teacher reference recording (reciter named + rights confirmed, checked in course review), record-and-compare in the browser (Opus ~24 kbit/s, AAC on Safari, file fallback), opt-in send to teacher with voice notice, teacher feedback, 90-day expiry, local or S3/R2 storage |
| 7 | **Certificates** ✅ | All lessons done + every quiz ≥ 70% → learner-chosen name, unguessable code, public `/verify/<code>` page (noindex), printable HTML certificate, PDF for Latin-script names, revoke with private reason + audit log |
| 8 | **i18n + offline** ✅ | Punjabi UI (draft, needs native review) with English fallback, language from choice → cookie → browser, `/pa/` links; self-hosted Gurmukhi font; logical CSS ready for RTL; installable PWA; learner-chosen "Save for offline" per course (only if every shown source allows offline, 30-day expiry); offline page; progress outbox synced to `/api/progress`; device data cleared on sign-out or account change; click-to-load video |

### Phase 2 (after pilot)

Live classes (timezones, Jitsi/Zoom/Meet links, attendance, recordings to lessons) ·
moderated community and teacher Q&A · parent/guardian accounts and children under 18
with verifiable parental consent · daily Hukamnama widget · Shahmukhi (RTL), Hindi,
Spanish · cohorts managed by sangat admins · donations.

### Phase 3

AI study helper (only with citations to Ang/line, refuses to generate Gurbani, routes
doubts to a teacher, outputs reviewed) · React Native/Expo app · Meilisearch ·
adaptive video streaming at scale · teacher-training track certification.
