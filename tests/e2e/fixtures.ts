import "dotenv/config";
import { Client } from "pg";

/**
 * Test-only "Gurbani" fixture. The text is a neutral placeholder, NOT Gurbani —
 * tests must never contain scripture (see CONTRIBUTING.md).
 */
export const FIXTURE = {
  sourceId: "e2e-fixture-source",
  shabadId: "e2efixture:shabad1",
  lineId: "e2efixture:line1",
  text: "[test fixture line, not Gurbani]",
  ang: 999,
};

async function withDb<T>(fn: (c: Client) => Promise<T>) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

export function insertFixtureLine() {
  return withDb(async (c) => {
    await c.query(
      `INSERT INTO "ContentSource" (id, key, provider, kind, attribution, "licenseStatus")
       VALUES ($1, 'e2e:fixture', 'E2E fixture', 'GURBANI_TEXT', 'E2E fixture source', 'VERIFIED_ALLOWED')
       ON CONFLICT (id) DO NOTHING`,
      [FIXTURE.sourceId],
    );
    await c.query(
      `INSERT INTO "GurbaniShabad" (id, "sourceId", "angStart", "angEnd") VALUES ($1, $2, $3, $3) ON CONFLICT (id) DO NOTHING`,
      [FIXTURE.shabadId, FIXTURE.sourceId, FIXTURE.ang],
    );
    await c.query(
      `INSERT INTO "GurbaniLine" (id, "sourceId", "shabadId", ang, "orderInShabad", gurmukhi, checksum)
       VALUES ($1, $2, $3, $4, 1, $5, 'fixture') ON CONFLICT (id) DO NOTHING`,
      [FIXTURE.lineId, FIXTURE.sourceId, FIXTURE.shabadId, FIXTURE.ang, FIXTURE.text],
    );
  });
}

/** Removes courses created by e2e users with this email prefix, and the users. */
export function cleanup(emailPrefix: string) {
  return withDb(async (c) => {
    await c.query(`DELETE FROM "Course" WHERE "ownerId" IN (SELECT id FROM "user" WHERE email LIKE $1)`, [`${emailPrefix}%`]);
    await c.query(`DELETE FROM "ReviewRequest" WHERE "submittedById" IN (SELECT id FROM "user" WHERE email LIKE $1)`, [`${emailPrefix}%`]);
    await c.query(`DELETE FROM "user" WHERE email LIKE $1`, [`${emailPrefix}%`]);
  });
}

/** Removes the placeholder line. Only the spec that inserted it should call this. */
export function removeFixtureLine() {
  return withDb(async (c) => {
    await c.query(`DELETE FROM "GurbaniLine" WHERE id = $1`, [FIXTURE.lineId]);
    await c.query(`DELETE FROM "GurbaniShabad" WHERE id = $1`, [FIXTURE.shabadId]);
    await c.query(`DELETE FROM "ContentSource" WHERE id = $1`, [FIXTURE.sourceId]);
  });
}

/** A small published course (two lessons of plain teaching text) owned by a test user. */
export function insertPublishedCourse(run: string, ownerEmail: string) {
  const ids = {
    owner: `e2e-owner-${run}`, course: `e2e-course-${run}`, module: `e2e-mod-${run}`,
    lesson1: `e2e-l1-${run}`, lesson2: `e2e-l2-${run}`, slug: `e2e-progress-${run}`,
  };
  return withDb(async (c) => {
    await c.query(`INSERT INTO "user" (id, name, email, "updatedAt") VALUES ($1, 'E2E owner', $2, now())`, [ids.owner, ownerEmail]);
    await c.query(
      `INSERT INTO "Course" (id, slug, title, summary, status, "ownerId", "publishedAt", "updatedAt")
       VALUES ($1, $2, $3, '{"en":"Progress test"}', 'PUBLISHED', $4, now(), now())`,
      [ids.course, ids.slug, JSON.stringify({ en: `Progress course ${run}` }), ids.owner],
    );
    await c.query(`INSERT INTO "Module" (id, "courseId", position, title) VALUES ($1, $2, 1, '{"en":"Module"}')`, [ids.module, ids.course]);
    for (const [i, id] of [ids.lesson1, ids.lesson2].entries()) {
      await c.query(
        `INSERT INTO "Lesson" (id, "moduleId", position, slug, title) VALUES ($1, $2, $3, $4, $5)`,
        [id, ids.module, i + 1, `lesson-${i + 1}`, JSON.stringify({ en: `Lesson ${i + 1}` })],
      );
      await c.query(
        `INSERT INTO "LessonBlock" (id, "lessonId", position, type, "contentKind", data) VALUES ($1, $2, 1, 'TEXT', 'TEACHING', $3)`,
        [`${id}-b`, id, JSON.stringify({ body: { en: `Teaching text ${i + 1}` } })],
      );
    }
    return ids;
  });
}

/** A second placeholder line (three placeholder words), for quiz/vocab line references. */
export const QUIZ_LINE = { sourceId: "e2e-quiz-source", shabadId: "e2equiz:shabad1", lineId: "e2equiz:line1", ang: 998, text: "alphaword betaword gammaword" };

export function insertQuizLine() {
  return withDb(async (c) => {
    await c.query(
      `INSERT INTO "ContentSource" (id, key, provider, kind, attribution, "licenseStatus")
       VALUES ($1, 'e2e:quiz', 'E2E quiz fixture', 'GURBANI_TEXT', 'E2E quiz fixture source', 'VERIFIED_ALLOWED') ON CONFLICT (id) DO NOTHING`,
      [QUIZ_LINE.sourceId],
    );
    await c.query(`INSERT INTO "GurbaniShabad" (id, "sourceId", "angStart", "angEnd") VALUES ($1, $2, $3, $3) ON CONFLICT (id) DO NOTHING`,
      [QUIZ_LINE.shabadId, QUIZ_LINE.sourceId, QUIZ_LINE.ang]);
    await c.query(
      `INSERT INTO "GurbaniLine" (id, "sourceId", "shabadId", ang, "orderInShabad", gurmukhi, checksum)
       VALUES ($1, $2, $3, $4, 1, $5, 'fixture') ON CONFLICT (id) DO NOTHING`,
      [QUIZ_LINE.lineId, QUIZ_LINE.sourceId, QUIZ_LINE.shabadId, QUIZ_LINE.ang, QUIZ_LINE.text],
    );
  });
}

export function removeQuizLine() {
  return withDb(async (c) => {
    await c.query(`DELETE FROM "VocabCard" WHERE "lineId" = $1`, [QUIZ_LINE.lineId]);
    await c.query(`DELETE FROM "GurbaniLine" WHERE id = $1`, [QUIZ_LINE.lineId]);
    await c.query(`DELETE FROM "GurbaniShabad" WHERE id = $1`, [QUIZ_LINE.shabadId]);
    await c.query(`DELETE FROM "ContentSource" WHERE id = $1`, [QUIZ_LINE.sourceId]);
  });
}

/** Test shortcut: publish a course directly (the review flow itself is covered in course-builder.spec). */
export function publishCourseByTitle(title: string) {
  return withDb((c) =>
    c.query(`UPDATE "Course" SET status = 'PUBLISHED', "publishedAt" = now() WHERE title->>'en' = $1`, [title]),
  );
}

/** Adds a one-question multiple-choice quiz ("Alpha"/"Beta", Beta is right) to a lesson. */
export function addMcqQuiz(lessonId: string) {
  return withDb(async (c) => {
    const blockId = `${lessonId}-quiz`;
    await c.query(
      `INSERT INTO "LessonBlock" (id, "lessonId", position, type, "contentKind", data) VALUES ($1, $2, 2, 'QUIZ', 'TEACHING', $3)`,
      [blockId, lessonId, JSON.stringify({ title: { en: "Quick check" } })],
    );
    await c.query(
      `INSERT INTO "QuizQuestion" (id, "blockId", position, type, prompt, options, answer) VALUES ($1, $2, 1, 'MCQ', $3, $4, $5)`,
      [`${blockId}-q1`, blockId, JSON.stringify({ en: "Which option is right?" }),
        JSON.stringify([{ id: "a", text: { en: "Alpha" } }, { id: "b", text: { en: "Beta" } }]), JSON.stringify("b")],
    );
    return blockId;
  });
}

/** A one-second 440 Hz tone as a WAV file (a stand-in reference recording). */
export function toneWav(seconds = 1, rate = 8000): Buffer {
  const samples = seconds * rate;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + samples * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) buf.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  return buf;
}

/** Removes audio uploaded by e2e users with this email prefix: rows and files (local storage driver). */
export function cleanupAudio(emailPrefix: string) {
  return withDb(async (c) => {
    const { rows } = await c.query<{ id: string; storageKey: string }>(
      `SELECT id, "storageKey" FROM "AudioAsset" WHERE "uploadedById" IN (SELECT id FROM "user" WHERE email LIKE $1)`,
      [`${emailPrefix}%`],
    );
    const { rm } = await import("node:fs/promises");
    const root = (await import("node:path")).resolve(process.env.STORAGE_DIR ?? ".storage");
    for (const r of rows) await rm(`${root}/${r.storageKey}`, { force: true });
    await c.query(`DELETE FROM "AudioAsset" WHERE id = ANY($1)`, [rows.map((r) => r.id)]);
    return rows.length;
  });
}

export function storageKeyOf(audioId: string) {
  return withDb(async (c) => (await c.query<{ storageKey: string }>(`SELECT "storageKey" FROM "AudioAsset" WHERE id = $1`, [audioId])).rows[0]?.storageKey);
}

/** A learner recording that expired yesterday (file + row), for the retention job test. */
export function insertExpiredRecording(userEmail: string) {
  return withDb(async (c) => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const key = `recordings/e2e/${Date.now()}.wav`;
    const file = path.resolve(process.env.STORAGE_DIR ?? ".storage", key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, toneWav());
    const id = `e2eexpired${Date.now()}`;
    await c.query(
      `INSERT INTO "AudioAsset" (id, kind, "storageKey", "mimeType", "sizeBytes", "uploadedById", "expiresAt")
       VALUES ($1, 'SUBMISSION', $2, 'audio/wav', 100, (SELECT id FROM "user" WHERE email = $3), now() - interval '1 day')`,
      [id, key, userEmail],
    );
    return { id, file };
  });
}

/** A placeholder line from its own source, with the source's offline permission set as given. */
export function insertSourcedLine(id: string, allowOffline: boolean) {
  const sourceId = `e2e-src-${id}`;
  return withDb(async (c) => {
    await c.query(
      `INSERT INTO "ContentSource" (id, key, provider, kind, attribution, "licenseStatus", "allowOffline")
       VALUES ($1, $2, 'E2E fixture', 'GURBANI_TEXT', $3, 'VERIFIED_ALLOWED', $4)`,
      [sourceId, `e2e:${id}`, `E2E source ${id}`, allowOffline],
    );
    await c.query(`INSERT INTO "GurbaniShabad" (id, "sourceId", "angStart", "angEnd") VALUES ($1, $2, 997, 997)`, [`${id}:shabad`, sourceId]);
    await c.query(
      `INSERT INTO "GurbaniLine" (id, "sourceId", "shabadId", ang, "orderInShabad", gurmukhi, checksum)
       VALUES ($1, $2, $3, 997, 1, '[test fixture line, not Gurbani]', 'fixture')`,
      [`${id}:line`, sourceId, `${id}:shabad`],
    );
    return { lineId: `${id}:line`, attribution: `E2E source ${id}` };
  });
}

export function removeSourcedLine(id: string) {
  return withDb(async (c) => {
    await c.query(`DELETE FROM "GurbaniLine" WHERE id = $1`, [`${id}:line`]);
    await c.query(`DELETE FROM "GurbaniShabad" WHERE id = $1`, [`${id}:shabad`]);
    await c.query(`DELETE FROM "ContentSource" WHERE id = $1`, [`e2e-src-${id}`]);
  });
}

/** Appends a scripture block showing the given line to a lesson. */
export function addShabadBlock(lessonId: string, lineId: string) {
  return withDb((c) =>
    c.query(
      `INSERT INTO "LessonBlock" (id, "lessonId", position, type, "contentKind", data) VALUES ($1, $2, 2, 'SHABAD', 'SCRIPTURE', $3)`,
      [`${lessonId}-shabad`, lessonId, JSON.stringify({ lineIds: [lineId] })],
    ),
  );
}

/** Appends a YouTube video block to a lesson. */
export function addVideoBlock(lessonId: string) {
  return withDb((c) =>
    c.query(
      `INSERT INTO "LessonBlock" (id, "lessonId", position, type, "contentKind", data) VALUES ($1, $2, 3, 'VIDEO', 'TEACHING', $3)`,
      [`${lessonId}-video`, lessonId, JSON.stringify({ url: "https://www.youtube.com/watch?v=e2eTestVid0", title: { en: "Test video" }, transcript: { en: "Test transcript" } })],
    ),
  );
}

/**
 * For account deletion, owned by an existing user: a draft, a published course (with a past
 * review and a lesson whose reference recording names the owner as reciter), and a course
 * under revision (back to draft, `publishedAt` cleared) that a learner is enrolled in.
 */
export function insertOwnedCourses(run: string, ownerEmail: string, learnerEmail: string, reciter: string) {
  const ids = {
    draft: `e2e-del-draft-${run}`, published: `e2e-del-pub-${run}`, revising: `e2e-del-rev-${run}`, review: `e2e-del-rr-${run}`,
    learner: `e2e-del-learner-${run}`, lesson: `e2e-del-lesson-${run}`, audio: `e2edelaudio${run}`,
  };
  return withDb(async (c) => {
    const { rows } = await c.query(`SELECT id FROM "user" WHERE email = $1`, [ownerEmail]);
    const owner = rows[0].id as string;
    for (const [id, title, published] of [[ids.draft, `Draft ${run}`, false], [ids.published, `Published ${run}`, true], [ids.revising, `Revising ${run}`, false]] as const) {
      await c.query(
        `INSERT INTO "Course" (id, slug, title, summary, status, "ownerId", "publishedAt", "updatedAt")
         VALUES ($1, $1, $2, '{"en":"x"}', $3, $4, $5, now())`,
        [id, JSON.stringify({ en: title }), published ? "PUBLISHED" : "DRAFT", owner, published ? new Date() : null],
      );
    }
    await c.query(`INSERT INTO "ReviewRequest" (id, "courseId", "submittedById", decision, "decidedAt") VALUES ($1, $2, $3, 'PUBLISHED', now())`, [ids.review, ids.published, owner]);
    await c.query(`INSERT INTO "user" (id, name, email, "updatedAt") VALUES ($1, 'Learner', $2, now())`, [ids.learner, learnerEmail]);
    for (const course of [ids.published, ids.revising]) {
      await c.query(`INSERT INTO "Enrollment" (id, "userId", "courseId") VALUES ($1, $2, $3)`, [`${ids.learner}-enr-${course}`, ids.learner, course]);
    }
    // A recitation lesson in the published course, with the owner's own reference recording.
    await c.query(
      `INSERT INTO "AudioAsset" (id, kind, "storageKey", "mimeType", reciter, "rightsConfirmedAt", "uploadedById")
       VALUES ($1, 'LESSON', $2, 'audio/wav', $3, now(), $4)`,
      [ids.audio, `reference/e2e-del-${run}.wav`, reciter, owner],
    );
    await c.query(`INSERT INTO "Module" (id, "courseId", position, title) VALUES ($1, $2, 1, '{"en":"Module"}')`, [`${ids.lesson}-m`, ids.published]);
    await c.query(`INSERT INTO "Lesson" (id, "moduleId", position, slug, title) VALUES ($1, $2, 1, 'read-aloud', '{"en":"Read aloud"}')`, [ids.lesson, `${ids.lesson}-m`]);
    await c.query(
      `INSERT INTO "LessonBlock" (id, "lessonId", position, type, "contentKind", data) VALUES ($1, $2, 1, 'RECITATION', 'TEACHING', $3)`,
      [`${ids.lesson}-b`, ids.lesson, JSON.stringify({ title: { en: "Read along" }, practiceText: "ੳ ਅ ੲ", referenceAudioId: ids.audio, reciter })],
    );
    return ids;
  });
}

export function courseOwnership(ids: Awaited<ReturnType<typeof insertOwnedCourses>>) {
  return withDb(async (c) => ({
    draft: (await c.query(`SELECT 1 FROM "Course" WHERE id = $1`, [ids.draft])).rowCount,
    published: (await c.query(`SELECT "ownerId", status FROM "Course" WHERE id = $1`, [ids.published])).rows[0],
    revising: (await c.query(`SELECT "ownerId", status FROM "Course" WHERE id = $1`, [ids.revising])).rows[0],
    review: (await c.query(`SELECT "submittedById" FROM "ReviewRequest" WHERE id = $1`, [ids.review])).rows[0],
    enrolments: (await c.query(`SELECT 1 FROM "Enrollment" WHERE "courseId" = ANY($1)`, [[ids.published, ids.revising]])).rowCount,
    audio: (await c.query(`SELECT reciter, "uploadedById" FROM "AudioAsset" WHERE id = $1`, [ids.audio])).rows[0],
    blockReciter: (await c.query(`SELECT data->>'reciter' AS reciter FROM "LessonBlock" WHERE id = $1`, [`${ids.lesson}-b`])).rows[0],
  }));
}

/** Removes audio rows by id (for recordings whose uploader was deleted, which `cleanupAudio` can't find). */
export function removeAudioRows(ids: string[]) {
  return withDb((c) => c.query(`DELETE FROM "AudioAsset" WHERE id = ANY($1)`, [ids]));
}

/** Removes courses by id (for courses whose owner was deleted, which `cleanup` can't find). */
export function removeCourses(ids: string[]) {
  return withDb((c) => c.query(`DELETE FROM "Course" WHERE id = ANY($1)`, [ids]));
}

export function setUserLocale(email: string, locale: string) {
  return withDb((c) => c.query(`UPDATE "user" SET locale = $2 WHERE email = $1`, [email, locale]));
}

export function userLocale(email: string) {
  return withDb(async (c) => (await c.query(`SELECT locale FROM "user" WHERE email = $1`, [email])).rows[0]?.locale as string | undefined);
}

/** Enrols an existing user and issues them a certificate directly (for take-down tests). */
export function enrolWithCertificate(email: string, courseId: string, code: string) {
  return withDb(async (c) => {
    const { rows } = await c.query(`SELECT id FROM "user" WHERE email = $1`, [email]);
    const userId = rows[0].id as string;
    await c.query(`INSERT INTO "Enrollment" (id, "userId", "courseId") VALUES ($1, $2, $3)`, [`${userId}-enr`, userId, courseId]);
    await c.query(`INSERT INTO "Certificate" (id, "userId", "courseId", "verificationCode", "nameOnCertificate") VALUES ($1, $2, $3, $4, 'Test Learner')`, [`${userId}-cert`, userId, courseId, code]);
  });
}

export function auditActions(entityId: string) {
  return withDb(async (c) => (await c.query(`SELECT action, meta FROM "AuditLog" WHERE "entityId" = $1 ORDER BY "createdAt"`, [entityId])).rows);
}

/** Adds a one-question quiz to a lesson, and returns its block id. */
export function addQuizBlock(lessonId: string, title: string) {
  const blockId = `${lessonId}-quiz`;
  return withDb(async (c) => {
    await c.query(`INSERT INTO "LessonBlock" (id, "lessonId", position, type, "contentKind", data) VALUES ($1, $2, 5, 'QUIZ', 'TEACHING', $3)`,
      [blockId, lessonId, JSON.stringify({ title: { en: title } })]);
    await c.query(`INSERT INTO "QuizQuestion" (id, "blockId", position, type, prompt, options, answer) VALUES ($1, $2, 1, 'MCQ', $3, $4, $5)`,
      [`${blockId}-q1`, blockId, JSON.stringify({ en: "Q?" }), JSON.stringify([{ id: "a", text: { en: "A" } }, { id: "b", text: { en: "B" } }]), JSON.stringify("a")]);
    return blockId;
  });
}

/** Sets a user's display name, enrols them and records quiz attempts, all directly. */
export function setUpLearner(email: string, name: string, courseId: string, attempts: [string, number][] = [], enrol = true) {
  return withDb(async (c) => {
    const { rows } = await c.query(`UPDATE "user" SET name = $2 WHERE email = $1 RETURNING id`, [email, name]);
    const userId = rows[0].id as string;
    if (enrol) await c.query(`INSERT INTO "Enrollment" (id, "userId", "courseId") VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [`${userId}-enr-${courseId}`, userId, courseId]);
    for (const [i, [blockId, score]] of attempts.entries()) {
      await c.query(`INSERT INTO "QuizAttempt" (id, "userId", "blockId", answers, score) VALUES ($1, $2, $3, '{}', $4)`, [`${userId}-qa-${i}`, userId, blockId, score]);
    }
  });
}
