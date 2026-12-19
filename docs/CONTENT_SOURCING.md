# Content sourcing & licence register

**Rule:** no Gurbani text, transliteration, translation, word meaning or reference audio
reaches learners unless its `ContentSource` row is `VERIFIED_ALLOWED`. A named person
must have checked the licence and recorded the evidence here. Nobody types scripture into
the app by hand, and nobody generates it, including AI tools and code contributors.

## Register

| Source key | What | Licence (as found) | Status | Checked by / date | Evidence |
|---|---|---|---|---|---|
| `banidb:*` | Gurmukhi, transliterations, translations via BaniDB API (Khalis Foundation) | **Unclear, see below** | `PENDING_REVIEW` | Desk research 2026-12-19, not yet confirmed by a person | banidb.com/tos, banidb.com/nposl, github.com/KhalisFoundation/banidb-api |

## BaniDB: what we found (2026-12-19) and open questions

What we found on the pages listed in the register:

- **Two different licences.** The website ToS says API data is "additionally subject to"
  the **Non-Profit Open Software License 3.0 (NPOSL-3.0)**, and that the ToS takes
  precedence over it. The `banidb-api` GitHub repo carries an **MIT** licence. It is
  unclear which one governs the *data* (MIT may cover only the API server code).
- **ToS obligations (as written):**
  - credit BaniDB in writing and show the BaniDB logo;
  - use BaniDB data "in its entirety" (no excluding Gurbani data without written permission);
  - if you keep a database copy, update it and release the update at least every 90 days;
  - contribute **20 submissions/votes per month** to BaniDB, *or* pay $15/month ($150/year) instead;
  - wording that materials are for "personal, non-commercial use" and must not be
    redistributed without written permission (it is unclear whether this covers API data).
- **Translations:** BaniDB lists several translators and teekas (e.g. Bhai Manmohan Singh
  (SGPC), Prof. Sahib Singh's Darpan (SGPC), Dr. Sant Singh Khalsa, Fareedkot Teeka). We
  found **no per-translation licence**. Rights for each translator must be confirmed
  separately.
- **API details:** we could not reach the public API docs (`api.banidb.com/v2/docs`
  returned 404), so endpoints, field names, rate limits and API-key policy are **not
  verified**. We will not code against guessed endpoints.

### Questions to send to Khalis Foundation (banidb.com/contact) before increment 3

1. May a free, non-profit LMS store a copy of BaniDB data in its own database (with
   the 90-day refresh) and **cache it offline on learners' devices** (PWA)?
2. Which licence governs the data: NPOSL-3.0, MIT, or the ToS? Does our network-served
   app count as "distribution" under NPOSL §5?
3. Does "use in its entirety" stop us from showing **only selected lines**
   (e.g. Japji Sahib Pauri 1–5) in a lesson?
4. Which translations and transliterations may we show, and with what attribution for each translator?
5. Logo usage rules, and the exact attribution wording you prefer.
6. Production API base URL, rate limits, and whether we need an API key.
7. Can our reviewers' corrections count toward the monthly contribution requirement?

## If BaniDB permission is slow or refused

Other databases to check (we have **not** checked their licences, so don't assume
either is usable): the Shabad OS database, and SGPC-published texts. Same process
applies: register the source as `PENDING_REVIEW`, record the licence evidence, and get
sign-off.

## Audio

**What the app does today (increment 6).** A teacher can attach a reference recording to a
recitation-practice block. To upload one they must name the person speaking and confirm
it is their own voice or that the reciter gave written permission (including offline use).
The name is shown to learners ("Recorded by …"), and the recording is checked by the second
reviewer before the course is published. This covers a teacher's own recordings of Gurmukhi
letters, words and santhiya for their course.

**Not yet:** a shared, library-wide reference recording for each Gurbani line (`LineAudio`).
That needs the full process below and arrives with the Gurbani viewer.

Reference pronunciation (santhiya) audio needs **written consent from the reciter** and
a licence for our use (including offline caching). Record it on the `ContentSource` of
kind `AUDIO`. Learner recordings are private, expire (`AudioAsset.expiresAt`), and are
never used to train anything.
