# Gurbani Vidya: an open LMS for learning Sri Guru Granth Sahib Ji

A free, open-source learning platform for reading and understanding Gurbani. It is
built for learners anywhere, on any device, including slow connections and low-end phones.

> "Gurbani Vidya" is a placeholder name. Change it in `src/i18n/messages/en.ts`.

**Status:** MVP increments 1, 2 and 4–8 are done: auth, roles, consent, data export/delete; course builder with two-person review, curriculum templates, public catalog; learner progress, private streaks, Sehaj Paath tracker and an offline-ready progress sync API; quizzes (multiple choice, matching), private reflections with teacher feedback, and spaced-repetition vocabulary practice; course certificates with a public verification page; Gurmukhi read-aloud practice with reference recordings, record-and-compare and teacher feedback; a Punjabi interface (draft, awaiting review by a fluent speaker) and an installable app that can save courses for offline study. Increment 3 (Gurbani viewer) is waiting on BaniDB permission.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the plan.

## Respect comes first

- Gurbani is shown **exactly as sourced**, with its Ang and line reference. It is never
  typed by hand, paraphrased as scripture, or generated.
- Every source's licence is recorded and checked by a person before learners see it:
  [docs/CONTENT_SOURCING.md](docs/CONTENT_SOURCING.md).
- Commentary is published only after a reviewer who did not write it approves it.
- No ads, anywhere.

## Run it locally

You need Node 22+ and PostgreSQL 16 (local, Docker or a free Neon database).

```bash
npm install
```

```bash
cp .env.example .env
```

Fill in `DATABASE_URL` and `BETTER_AUTH_SECRET` (for example from `openssl rand -base64 32`), then:

```bash
npm run db:migrate
```

```bash
npx prisma db seed
```

This adds the 7 curriculum templates (outlines only, no Gurbani).

```bash
npm run dev
```

Open http://localhost:3000 and sign in with any email. With no email provider set, the
sign-in link is printed in the terminal and saved to `.dev-mail/<email>.txt`.

Make yourself the first platform admin (after signing in once):

```bash
npm run role:grant -- you@example.org SUPER_ADMIN
```

Audio recordings are stored in `.storage/` by default. For production, see the storage
settings in `.env.example` and schedule the daily retention job (`npm run audio:purge`).

## Tests

```bash
npm test
```

```bash
npm run build && npm run test:e2e
```

The e2e tests start the app on port 3100 and walk through the real magic-link flow.
The service worker only registers in production builds (`npm run build && npm start`), so
try offline features there; set `NEXT_PUBLIC_ENABLE_SW=1` to try it with `npm run dev`.

## Docs

- [Architecture, stack, schema, MVP scope](docs/ARCHITECTURE.md)
- [Content sourcing & licence register](docs/CONTENT_SOURCING.md)
- [Deployment plan (pilot)](docs/DEPLOYMENT.md)
- [Privacy & compliance notes](docs/COMPLIANCE.md)
- [Guide for teachers, reviewers and admins](docs/TEACHER_ADMIN_GUIDE.md)
- [Translating the interface](docs/TRANSLATING.md)
- [Contributing](CONTRIBUTING.md)
