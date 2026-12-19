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
