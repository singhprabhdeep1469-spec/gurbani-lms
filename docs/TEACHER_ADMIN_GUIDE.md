# Guide for teachers, reviewers and admins

This guide is updated with each release. It covers what exists today: roles, building
courses, and review.

## Roles

| Role | Can do |
|---|---|
| Student | Learn. Everyone has this role. |
| Teacher / Giani | Create courses, edit their own drafts, (later) give feedback on recordings |
| Content reviewer | Approve or send back courses written by **other people** |
| Sangat admin | Manage their own sangat (cohorts and members come in a later release) |
| Platform admin | Everything, including giving roles and verifying source licences |

Platform admins give roles at **Admin → Users and roles**. The very first admin is created
from the command line: `npm run role:grant -- email@example.org SUPER_ADMIN`.

## Building a course (teachers)

1. Go to **Teach**. Create a course, or **copy a curriculum template**.
2. Add **modules**, then **lessons** inside each module. Use ↑ ↓ to reorder.
3. Open a lesson and **add content**:
   - **Text:** your teaching. Choose the label **Teaching** for general material or
     **Commentary** for your interpretation of Gurbani. Learners see the label.
   - **Gurbani passage:** choose lines from the Gurbani library by their ids. You never
     type Gurbani yourself. Only lines from verified sources are accepted, and learners
     see the Ang and the source.
   - **Audio / Video:** an https link plus a **transcript** (required, for deaf and
     hard-of-hearing learners and for slow connections). Add a captions file for video if you can.
   - English is required for every field, so reviewers share a common language. Punjabi is optional.
4. Use **Preview** to see exactly what learners will see.
5. **Submit for review.** You can't edit while the course is in review, but you can
   withdraw it.
6. If the reviewer requests changes, their notes appear at the top of the course page. Make the changes and submit again.
7. To change a published course, use **Revise**. This hides the course from learners until it is approved again.

### Quizzes, reflections and vocabulary

- **Quiz:** add a Quiz block, then add questions under it:
  - *Multiple choice:* one option per line, then the number of the correct option. An
    explanation is optional and is shown after the learner answers.
  - *Matching:* one pair per line, written `term = meaning`. Gurmukhi letters and Punjabi
    words can be typed. A **word from Gurbani** must be written `@lineId#wordNumber`
    (counting from 0), so it comes from the verified source and shows its Ang.
  - Learners can try as many times as they like. Their best score is kept privately,
    and answers are never sent to their browser before they submit.
  - To change a question, delete it and add it again.
- **Assignment (reflection):** learners write a short private reflection. Read them and
  reply under **Teach → Reflections**. Only you (the course owner) and platform admins
  can see them.
- **Vocabulary:** on the course page, open **Vocabulary**. Learners who take the course
  practise these words with spaced repetition (at most 10 new words a day). Vocabulary is
  reviewed as part of the course.

Template lessons contain notes marked `[TEMPLATE]`. Replace all of them before you submit.

### Recitation practice (audio)

Add a **Recitation practice** block to let learners read aloud and compare with a reference.

- **Text to read:** type Gurmukhi letters, words or Punjabi sentences. **Never type Gurbani**:
  for Gurbani, add verified line ids so the text comes from the source. You can use both.
- **Reference recording (optional):** upload a file (MP3, M4A, Ogg, WebM or WAV, under 4 MB)
  or record it in the browser. Name the person speaking and confirm you have the right to use
  the recording. Learners see "Recorded by <name>". A clear, unhurried santhiya-style reading works best.
- **Learners** listen (they can slow it to 0.75×), record themselves, and press *Play reference,
  then mine* to compare. Their recording stays on their device unless they choose *Send to my teacher*.
- **Your feedback:** sent recordings appear under *Teach → Reflections* with the reference beside
  them. Write your feedback and send it; the learner sees it under the exercise.
- Recordings are deleted after **90 days**, when the learner deletes them, or with their account.
  If you want to keep notes, keep them in your feedback, not by downloading recordings.
- Recordings made in Chrome or Android (WebM/Opus) may not play in Safari on older iPhones and Macs.
  Listen on a Chrome-based browser or a recent Safari if one won't play.

## Reviewing (reviewers)

Open **Review** to see courses waiting for review. You never see your own courses there.
Read the full preview and check:

- Every Gurbani passage is the intended one (check the Ang and line).
- Commentary is accurate and labelled as commentary, never presented as Gurbani or as a translation.
- Nothing is disrespectful in tone, imagery or placement.
- Transcripts match the audio and video.
- Quiz answers and vocabulary meanings are correct, and any Gurbani word in them comes from a sourced line.

**Approve and publish** makes the course public immediately. **Request changes** needs a
note for the author. Either way the course owner gets an email, in their language, with your
notes exactly as you wrote them, so write them for the author to read. If you're unsure about a religious point, request changes and ask a
Giani. Don't approve while you're in doubt. Every decision is saved in the audit log.

## Learner progress (what learners see)

- Anyone can read published lessons without an account. Signing in saves progress.
- Taking a quiz or writing a reflection also adds the course to "My learning".
- **Practise** shows vocabulary that's due. Learners reveal the meaning and say how well
  they remembered; the next review is scheduled accordingly.
- **Mark lesson as complete** at the end of each lesson. The course page shows ticks, a
  progress bar and a **Continue** link. Completing every lesson completes the course.
- **My learning** shows a private, gentle learning rhythm: days in a row, and days
  studied in the last 30. A streak isn't lost until the end of the next day. Nobody else
  sees it, and there are no rankings.
- **Sehaj Paath** tracks Angs read (1–1430), with an optional target date and the pace
  needed. Guidance on the maryada for starting and completing a paath is left to each Gurdwara.

## Certificates

- A learner can get a certificate once they have completed **every lesson** and scored at
  least **70%** on **every quiz** (their best attempt counts; quizzes without questions are
  ignored). The certificate page lists anything still missing.
- The learner chooses the name to print (any script) and confirms they understand that
  the name, course and date are visible to anyone with the link. The name can't be changed afterwards.
- Each certificate has a code like `7KQ2-M9XA-T3VD` and a QR code. Anyone can check it at
  `/verify` without an account. The page never shows the learner's email.
- **Print or save as PDF** works for every script. A direct PDF download is offered only
  when the name and course title are in Latin script, because the PDF library can't yet
  place Gurmukhi vowel signs correctly. We never produce a malformed Gurmukhi name.
- Certificates carry **no Gurbani, Ik Onkar or Khanda**, because they get printed, filed and
  thrown away. They say they record course completion and are not a religious qualification.
- The course owner (or a super admin) can **revoke** a certificate under
  *Teach → course → Certificates*. Give a reason; it's kept private and logged. The public
  page then says "revoked". A revoked certificate can't be reissued from the app yet, so
  to correct a misspelt name, ask a super admin (see limitations).

### Running the audio retention job (admins)

Expired recordings can't be played from the moment they expire, but their files must still be
deleted. Once a day, either run `npm run audio:purge` on the server, or call
`POST /api/cron/purge-audio` with the header `Authorization: Bearer <CRON_SECRET>` from your
host's scheduler (Vercel Cron sends GET, which also works). It also removes uploaded reference
recordings that no lesson uses after a day.

## Seeing your learners' progress (teachers)

Open your course and choose **Learners** (shown once the course has been published).
You'll see, for this course only:

- how many learners have joined and how many have completed every lesson;
- for each lesson, how many have completed it, and for each quiz, how many tried it and
  their average best score: useful for spotting a lesson that needs more explanation;
- each learner's lessons done, when they last completed a lesson, their best score in each
  quiz, and whether they have a certificate.

Learners are told, where they join a course and where they complete a lesson, that you can
see this. You can't see their streaks, Sehaj Paath, vocabulary practice or other courses.
Learners are listed by name, never ranked. Where a learner hasn't given a name, a shortened
email (like `s•••@example.com`) is shown so you can tell people apart; the full address isn't.
Platform admins can see this page for any course.

## Languages and offline use

- **Language.** Everyone can switch between English and ਪੰਜਾਬੀ with the buttons in the header.
  The choice is remembered. A link that starts with `/pa/` (for example `/pa/courses/<slug>`)
  opens in Punjabi, which is handy for sharing with a Punjabi-speaking class.
- **Write Punjabi versions of your course text** in the course builder's "(Punjabi, optional)"
  fields. Where you don't, learners using Punjabi see your English text.
- **Saving for offline.** Learners can press "Save for offline" on a course page to read its
  lessons without internet for 30 days. They can tick lessons complete offline; the ticks are
  sent when they reconnect. Quizzes, reflections and sending recordings need a connection.
  Your reference recordings are saved with the course, which is why uploading one asks you to
  confirm offline use is allowed.
- **A course can't be saved offline** if it shows Gurbani, a translation or a transliteration
  from a source whose licence doesn't allow storage on learners' devices. Learners then see
  which source. Admins record this per source (`allowOffline`) after checking the licence.
- **Corrections.** If you fix a published course, learners' saved copies update when they
  press "Update saved copy", or expire within 30 days.
- **Videos** from YouTube or Vimeo show a "Load video" button first, so nothing loads from
  those sites (and no data is used) until a learner asks.

## Taking a course down (platform admins)

**Admin → Courses** (`/admin/courses`) lists every course with its owner, learners and
certificates. Platform admins can:

- **Take down** a published course, with a reason. It disappears from learners at once:
  the catalog, lesson pages and the dashboard. Nothing is deleted: enrolments, progress and
  certificates are kept, certificates still verify, and learners can still open and print
  certificates they already have (their dashboard lists them). No new certificates are issued.
  Saved offline copies are removed the next time a learner's device is online (checked
  hourly). Until then a device that stays offline can still show its saved copy.
- **Put back** a taken-down course. It is published again as it was; archived courses can't be
  edited, so no new review is needed. To change it, put it back and use "Revise".
- The reason is private. It appears on this page and in the audit log (`course.takeDown`,
  `course.restore`), never to learners or the course owner.
- The course owner is emailed when their course is taken down and when it is put back. To tell
  them why, write a separate **Message to the course owner**: it is sent as written and also
  kept in the audit log. Leave it empty and the email says no message was added.

Use it for urgent problems (a Gurbani reference or attribution that is wrong, a licence that
was withdrawn, a complaint). For ordinary changes the owner should use "Revise".

## When a teacher deletes their account (admins)

- Courses that were never published, and that no learner is enrolled in or holds a
  certificate for, are deleted with the account.
- Courses that were ever published stay, so learners keep their progress and certificates.
  So does a course that was under revision (back in draft) when the teacher left, if it has
  learners. They no longer have an owner: reviewers see "a former teacher (account deleted)", and only
  platform admins can revise them. The audit log records `course.ownerDeleted` for each.
- Reference recordings the teacher uploaded keep playing in those courses, but the
  reciter's name is removed, so learners no longer see "Recorded by …". If the reciter was
  someone else who should still be credited, upload the recording again with their name.
- The teacher's own account page lists which courses will be deleted and which kept before
  they confirm. If they want a published course taken down, take it down for them first (Admin → Courses).
- The two-person rule still applies: an admin who revises such a course and submits it can't
  approve it themselves; another reviewer must.

## Known limitations (this release)

- The Punjabi interface text is a draft and still needs checking by a fluent speaker (see TRANSLATING.md).
- Offline: only lessons and their reference recordings are saved; the dashboard, practice,
  quizzes and Sehaj Paath need a connection.

- The Gurbani library browser arrives in the next release. Until then a Gurbani passage
  can only be added by line id, and the library is empty until a source licence is verified.
- Changing a published course hides it while it is revised. Draft versions alongside the live course are planned.
- Certificates: a revoked certificate can't be reissued in the app. To fix a misspelt name a super admin must delete the certificate row in the database, after which the learner can make it again. A reissue button is planned.
