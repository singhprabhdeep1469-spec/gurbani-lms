# Translating the interface

The app's own words (buttons, headings, notices) live in `src/i18n/messages/`.
**Gurbani is never in these files.** Gurbani, its transliterations and its translations come
only from licensed sources (see [CONTENT_SOURCING.md](CONTENT_SOURCING.md)), and a course's
own text is written by its teacher in the course builder.

| File | Language | Status |
|---|---|---|
| `en.ts` | English | Source of truth. Every key lives here first. |
| `pa.ts` | Punjabi (Gurmukhi) | **Draft. Needs review by a fluent Punjabi speaker before launch.** |

## Status of the Punjabi text

The Punjabi file was drafted by the development team, not by a native speaker. It is
complete enough to use, but it has **not** been checked by someone fluent. Before the pilot,
a reviewer from the sangat should read every string in context. In particular, check:

- **Tone and respect.** The text addresses learners as ਤੁਸੀਂ throughout. Notices about Sehaj
  Paath, Gurbani and the Guru (`sehaj.*`, `kindHelp.*`, `review.check*`) need the most care.
- **Religious terms.** ਸਹਿਜ ਪਾਠ, ਆਰੰਭ, ਸੰਪੂਰਨਤਾ, ਭੋਗ, ਮਰਯਾਦਾ, ਗਿਆਨੀ ਜੀ, ਅੰਗ and ਪੰਕਤੀ are
  used as many gurdwaras use them, but local usage varies.
- **The app's name.** "Gurbani Vidya" is shown as ਗੁਰਬਾਣੀ ਵਿੱਦਿਆ. Confirm the spelling
  (ਵਿੱਦਿਆ or ਵਿਦਿਆ) and whether the name should be translated at all.
- **Gendered verbs** in first-person statements the learner ticks ("I understand…"). These use
  ਸਮਝਦਾ/ਸਮਝਦੀ. A neutral wording would be better if one reads naturally.
- **Words people type.** `DELETE`, `PDF`, `@lineId#wordNumber` and file types stay in Latin
  letters because people have to type or recognise them exactly.

## How it works

- `pa.ts` may leave any key out. Missing keys **fall back to English**, so a half-finished
  translation never shows a blank or a key name.
- `{placeholders}` such as `{n}`, `{date}` or `{name}` must stay exactly as they are (same
  name, same braces). Move them anywhere in the sentence the grammar needs.
- A unit test (`tests/unit/i18n.test.ts`) fails if a Punjabi key doesn't exist in English,
  if placeholders differ, if a string is empty, or if less than 90% of the interface is translated.
- The language comes from, in order: the learner's choice (the English/ਪੰਜਾਬੀ buttons in the
  header, remembered in a `lang` cookie and on their account), then the browser's language.
  Links can force it: `/pa/courses` opens Punjabi and then shows the normal address.
- Sign-in emails use the language chosen on that device, else the language saved on the
  account (recorded at sign-up and whenever the person switches), else the browser's. Punjabi
  emails repeat the message in English underneath. The text is under `email.*`.
- Course content (titles, lesson text, quiz questions) has its own English and optional
  Punjabi fields in the course builder. Where a teacher hasn't written Punjabi, English is shown.

## Changing or adding a string

1. Add or change it in `en.ts`.
2. Add the Punjabi in `pa.ts` under the same key, or leave it out to fall back to English.
3. Run `npm test`.

## Adding a language

1. Add its code to `LOCALES` and `LOCALE_META` in `src/i18n/index.ts` (label in its own
   script, `htmlLang`, and `dir`: `"rtl"` for Shahmukhi or Urdu).
2. Create `src/i18n/messages/<code>.ts` typed `PartialMessages`, and register it in `getMessages`.
3. Check `negotiateLocale` for the browser language codes that should choose it.
4. The layout uses logical CSS (`ms-`/`me-`/`ps-`/`pe-`/`text-start`), so right-to-left
   languages mirror without code changes. Check every page by eye before release anyway.
5. Fonts: Gurmukhi is self-hosted in `public/fonts/`. A Shahmukhi font (for example Noto Nastaliq
   Urdu, OFL) would need adding the same way, with a `unicode-range`.

Shahmukhi is planned for phase 2. Until then, a browser asking for Shahmukhi (`pa-Arab`, or
`pa-PK`, where it is the usual script) gets English rather than Gurmukhi it may not read.
