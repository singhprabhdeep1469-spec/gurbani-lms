import { expect, test, type Page } from "@playwright/test";
import { rm } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { cleanup, cleanupAudio, publishCourseByTitle, toneWav } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-er-${run}`;
const teacherEmail = `${prefix}-teacher@example.test`;
const teacherName = `Erased Teacher ${run}`;
const publishedTitle = `Erasure published ${run}`;
const draftTitle = `Erasure draft ${run}`;
const FORMER_TEACHER_ID = "system-former-teacher";

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

const keptAudio: string[] = [];

test.afterAll(async () => {
  // Transferred courses and kept recordings no longer belong to an e2e user: remove them by id.
  await sql(`DELETE FROM "Course" WHERE title->>'en' LIKE $1`, [`Erasure % ${run}`]);
  const rows = await sql<{ storageKey: string }>(`DELETE FROM "AudioAsset" WHERE id = ANY($1) RETURNING "storageKey"`, [keptAudio]);
  for (const r of rows) await rm(path.resolve(process.env.STORAGE_DIR ?? ".storage", r.storageKey), { force: true });
  await cleanupAudio("e2e-er-");
  await cleanup("e2e-er-");
});

async function createCourse(page: Page, title: string, withReference: boolean) {
  await page.goto("/teach");
  await page.getByLabel("Title (English)", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await page.getByLabel("Module title (English)", { exact: true }).fill("Module");
  await page.getByRole("button", { name: "Add module" }).click();
  await page.getByTestId("module").getByLabel("Lesson title (English)").fill("Lesson");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await page.waitForURL(/\/teach\/lessons\//);
  const lessonId = page.url().split("/").pop()!.split("?")[0];
  if (!withReference) return { lessonId };

  await page.getByText("Add content: Recitation practice").click();
  const form = page.locator("form").filter({ has: page.locator('input[name="type"][value="RECITATION"]') }).last();
  await form.getByLabel("Practice title (English)").fill("Read along");
  await form.getByLabel(/Text to read/).fill("ੳ ਅ ੲ");
  // The teacher records in their own voice and names themselves as the reciter.
  await form.getByLabel("Name of the person speaking").fill(teacherName);
  await form.getByLabel(/This is my own voice/).check();
  await form.locator('input[type="file"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: toneWav() });
  await form.getByRole("button", { name: "Upload recording" }).click();
  await expect(form.getByTestId("reference-status")).toHaveText("Recording uploaded. Save the block to use it.");
  await form.getByRole("button", { name: "Add content" }).click();
  await expect(page.getByTestId("flash").filter({ visible: true })).toHaveText("Saved.");
  const src = await page.getByTestId("reference").filter({ visible: true }).first().locator("audio").getAttribute("src");
  return { lessonId, refSrc: src! };
}

test("a teacher who owns courses can still delete their account", async ({ browser }) => {
  const teacher = await (await browser.newContext()).newPage();
  await signUpAndOnboard(teacher, teacherEmail);
  await sql(`UPDATE "user" SET name = $1 WHERE email = $2`, [teacherName, teacherEmail]);
  grantRoleCli(teacherEmail, "TEACHER");
  const teacherId = (await sql<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [teacherEmail]))[0].id;

  const published = await createCourse(teacher, publishedTitle, true);
  const publishedAudioId = published.refSrc!.split("/").pop()!;
  keptAudio.push(publishedAudioId);
  // Submitted for review (a ReviewRequest row by the teacher), then approved.
  const publishedCourseId = (await sql<{ id: string }>(`SELECT id FROM "Course" WHERE title->>'en' = $1`, [publishedTitle]))[0].id;
  await sql(`INSERT INTO "ReviewRequest" (id, "courseId", "submittedById", decision, "decidedAt") VALUES ($1, $2, $3, 'PUBLISHED', now())`,
    [`e2e-er-rr-${run}`, publishedCourseId, teacherId]);
  await publishCourseByTitle(publishedTitle);
  const draft = await createCourse(teacher, draftTitle, true);
  const draftCourseId = (await sql<{ id: string }>(`SELECT id FROM "Course" WHERE title->>'en' = $1`, [draftTitle]))[0].id;
  const draftAudioId = draft.refSrc!.split("/").pop()!;

  // A learner is studying the published course.
  const learner = await (await browser.newContext()).newPage();
  await signUpAndOnboard(learner, `${prefix}-learner@example.test`);
  const slug = (await sql<{ slug: string }>(`SELECT slug FROM "Course" WHERE id = $1`, [publishedCourseId]))[0].slug;
  await learner.goto(`/courses/${slug}/${published.lessonId}`);
  await expect(learner.getByTestId("reference").filter({ visible: true }).first()).toContainText(`Recorded by ${teacherName}`);

  // ── The teacher deletes their account ──
  await teacher.goto("/account");
  await expect(teacher.getByTestId("delete-help-teacher")).toContainText("published courses stay available to learners");
  await teacher.getByLabel("Type DELETE to confirm").fill("DELETE");
  await teacher.getByRole("button", { name: "Delete my account" }).click();
  await teacher.waitForURL((u) => u.pathname === "/");
  await teacher.goto("/dashboard");
  await expect(teacher).toHaveURL(/\/sign-in/);

  // The user row is gone; the deletion is in the audit log with what happened to the courses.
  expect(await sql(`SELECT id FROM "user" WHERE id = $1`, [teacherId])).toHaveLength(0);
  const audit = await sql<{ meta: { transferredCourses: string[]; deletedCourses: string[] } }>(
    `SELECT meta FROM "AuditLog" WHERE action = 'account.delete' AND "entityId" = $1`, [teacherId]);
  expect(audit).toHaveLength(1);
  expect(audit[0].meta.transferredCourses).toEqual([publishedCourseId]);
  expect(audit[0].meta.deletedCourses).toEqual([draftCourseId]);

  // The published course now belongs to the platform's "former teacher" account; the draft is gone.
  const kept = await sql<{ ownerId: string; status: string }>(`SELECT "ownerId", status FROM "Course" WHERE id = $1`, [publishedCourseId]);
  expect(kept).toEqual([{ ownerId: FORMER_TEACHER_ID, status: "PUBLISHED" }]);
  expect(await sql(`SELECT id FROM "Course" WHERE id = $1`, [draftCourseId])).toHaveLength(0);
  expect(await sql<{ submittedById: string }>(`SELECT "submittedById" FROM "ReviewRequest" WHERE "courseId" = $1`, [publishedCourseId]))
    .toEqual([{ submittedById: FORMER_TEACHER_ID }]);

  // The learner keeps access, the reference recording still plays, and the teacher's name is not shown.
  await learner.reload();
  const ref = learner.getByTestId("reference").filter({ visible: true }).first();
  await expect(ref).toContainText("Recorded by a former teacher");
  await expect(learner.locator("body")).not.toContainText(teacherName);
  expect(await sql(`SELECT reciter, "uploadedById" FROM "AudioAsset" WHERE id = $1`, [publishedAudioId]))
    .toEqual([{ reciter: "a former teacher", uploadedById: null }]);
  expect(await sql(`SELECT data->>'reciter' AS reciter FROM "LessonBlock" WHERE data->>'referenceAudioId' = $1`, [publishedAudioId]))
    .toEqual([{ reciter: "a former teacher" }]);
  expect((await learner.request.get(published.refSrc!)).status()).toBe(200);
  const anon = await (await browser.newContext()).newPage();
  expect((await anon.request.get(published.refSrc!)).status()).toBe(200);

  // The draft's recording (row and file) was deleted with the draft.
  expect(await sql(`SELECT id FROM "AudioAsset" WHERE id = $1`, [draftAudioId])).toHaveLength(0);
  expect((await anon.request.get(draft.refSrc!)).status()).toBe(404);
});
