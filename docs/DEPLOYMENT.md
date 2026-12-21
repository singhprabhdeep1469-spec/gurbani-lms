# Deployment plan: pilot (about 50 learners)

The goal is a public web address for the pilot, within the $0–50 a month budget, run by people
who are not full-time developers. Everything below uses hosted services with free plans, so there
are no servers to patch.

## What runs where

| Part | Service | Plan | Cost |
|---|---|---|---|
| Web app (Next.js) and the daily clean-up job | Vercel | Hobby (free) or Pro ($20/month): see decision 2 | $0–20/month |
| Database (PostgreSQL 16) | Neon | Free | $0 |
| Sign-in and notification emails | Resend | Free | $0 |
| Audio recordings | Cloudflare R2 (S3-compatible) | Free | $0 |
| Web address | Any domain registrar | | about $10–15/year |

Free plans change. Check each one's current limits when you sign up; at 50 learners we expect to
use a small part of them. Expected total: **$1–2/month on free plans, or about $21/month on Vercel Pro.**

## Decisions you need to make first

1. **Where the data lives.** *Waiting for the legal reviewer (`COMPLIANCE.md` question 13).
   Don't create the Neon database or R2 bucket until it is answered: their region can't be
   changed later without moving the data.* The config uses Frankfurt as a placeholder, Germany (`fra1` on Vercel; pick
   *AWS Europe Central 1 (Frankfurt)* on Neon and the EU location on R2). That keeps UK and EU
   learners' data in the EU. Learners in India, Canada and the US are then served from Europe,
   which is legal in general terms but should be listed in the privacy policy.
   *Flag: not legal advice.* Ask the reviewer named in `COMPLIANCE.md` to confirm the choice of
   region and the cross-border wording, especially for India (DPDP Act) and Canada (PIPEDA).
2. **Vercel Hobby or Pro.** Vercel's Hobby plan is for personal, non-commercial use. A free
   community project may or may not count as that; I can't tell from here. Read Vercel's
   fair-use terms, or ask Vercel, or use Pro ($20/month), which is within budget.
3. **Who owns the accounts.** Open all accounts with a shared organisation email (for example
   `tech@your-domain.org`), not one person's address, and give a second trusted person access.
   Turn on two-factor sign-in everywhere.
4. **The web address**, for example `learn.your-sangat.org`. Emails must come from this domain:
   Resend only sends to other people once a domain is verified.

## Things that must be done before learners are invited

These are not technical, and the pilot shouldn't open without them:

- **Terms and Privacy Policy** are drafts (`terms-2026-12-draft`, `privacy-2026-12-draft`). A
  qualified person must review them, including the open questions in `COMPLIANCE.md`, and
  must name your organisation and a contact address in them. Then bump the versions in
  `src/lib/legal.ts`.
- **Gurbani text source.** BaniDB use is still `PENDING_REVIEW` (`CONTENT_SOURCING.md`). Until
  written permission arrives, courses can't show sourced Gurbani lines. The pilot can still run
  courses of teaching material, vocabulary and the teacher's own recordings, but say so plainly
  to the pilot group.
- **First courses reviewed** by a second person (the app enforces this) and checked by a Giani.

## Step by step

Each step says how to check it worked. Steps 1–4 take about an hour.

### 1. Database (Neon)
1. Create a project in the Frankfurt region, Postgres 16.
2. Copy two connection strings: the **pooled** one (its host contains `-pooler`) and the
   **direct** one.
3. Check: the Neon console shows the database `neondb` (or the name you chose).

### 2. Email (Resend)
1. Add your domain and add the DNS records Resend shows you (SPF, DKIM) at your registrar.
2. Create an API key with "sending access" only.
3. Check: Resend shows the domain as *Verified*.

### 3. Audio storage (Cloudflare R2)
1. Create a bucket `gurbani-lms-audio`, location EU. Leave public access **off**: recordings
   are private and the app streams them itself.
2. Create an API token with *Object Read & Write* on that bucket only.
3. Check: the bucket shows no public URL.

### 4. Web app (Vercel)
1. Import the GitHub repository. `vercel.json` already sets the region, the build command and
   the daily clean-up job.
2. Add these environment variables for **Production** only:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `DIRECT_URL` | Neon direct connection string (used only for migrations) |
| `BETTER_AUTH_SECRET` | output of `openssl rand -base64 32` (new; never reuse the dev one) |
| `BETTER_AUTH_URL` | `https://learn.your-domain.org` (no trailing slash) |
| `RESEND_API_KEY` | from step 2 |
| `EMAIL_FROM` | `Gurbani Vidya <no-reply@your-domain.org>` |
| `MAGIC_LINK_RATE_LIMIT_PER_MIN` | `30` |
| `STORAGE_DRIVER` | `s3` |
| `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
| `S3_BUCKET` | `gurbani-lms-audio` |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | from step 3 |
| `S3_REGION` | `auto` |
| `CRON_SECRET` | output of `openssl rand -base64 32` |

   Do **not** set `ALLOW_DEV_MAIL` in production.
3. Turn off preview deployments for now, or give them their own Neon branch. The build only
   runs database migrations for production, but a preview with production settings would still
   use the real database.
4. Add your domain under *Settings → Domains* and set the DNS record Vercel shows you.
5. Deploy. Check: the build log shows `prisma migrate deploy` applying the migrations, and the
   site opens at your address over HTTPS.

### 5. First admin and curriculum outlines
From your own computer, with the **direct** connection string:

```bash
DATABASE_URL="<neon direct string>" npx prisma db seed
```

Sign in on the live site once with your organisation email, then:

```bash
DATABASE_URL="<neon direct string>" npm run role:grant -- tech@your-domain.org SUPER_ADMIN
```

Check: the header shows **Admin**, and Teach lists the 7 outlines.

### 6. Smoke test (15 minutes)
- [ ] Sign in with a second email: the link arrives within a minute and is in the right language.
- [ ] Switch to ਪੰਜਾਬੀ: the interface changes and Gurmukhi shows in the right font.
- [ ] As a teacher, create a short course and submit it; as another account with the reviewer
      role, request changes. The teacher gets the "Changes requested" email.
- [ ] Upload a reference recording (under 4 MB) and record a learner take; both play back.
- [ ] Earn a certificate; the PDF downloads and `/verify/<code>` says *Valid*.
- [ ] Install the site on a phone (Add to Home Screen) and open a saved lesson in flight mode.
- [ ] *Vercel → Settings → Cron Jobs* lists `/api/cron/purge-audio`; *Run* returns 200.
- [ ] Export your data from Account, then delete a test account.

## Running it

- **Updates:** every push to `main` that passes CI deploys automatically. Database changes ship
  as migrations and run during the production build.
- **Backups:** Neon's free plan keeps only a short restore window. Before the pilot, decide
  whether that's enough. If not, a weekly `pg_dump` to a private, encrypted location is the
  simplest extra step. The dump contains personal data, so treat it like the database
  (who can access it, how long it's kept, deleted when an account is deleted?), and list it in
  the privacy policy. I can add this as a scheduled GitHub Action once you decide.
- **Errors:** Vercel's runtime logs show server errors, including failed emails
  (`[notify] owner email ... failed`). Look at them weekly during the pilot.
- **Rotating secrets:** changing `BETTER_AUTH_SECRET` signs everyone out; other keys can be
  changed at any time in Vercel, then redeploy.

## What the code already does for this host

- Sign-in rate limits are stored in the database (`rateLimit` table), so they hold across
  Vercel's many server instances.
- Reference recordings are limited to 4 MB, under Vercel's 4.5 MB request limit.
- Certificate fonts are bundled with the PDF route.
- Without an email provider, production refuses to send sign-in links instead of
  silently writing them to disk.
- Migrations use `DIRECT_URL` when it is set; the app uses the pooled `DATABASE_URL`.
