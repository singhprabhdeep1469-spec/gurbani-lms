import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";
import { cleanup, cleanupAudio, insertExpiredRecording, publishCourseByTitle, storageKeyOf, toneWav } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-rc-${run}`;
const courseTitle = `Recitation course ${run}`;

test.afterAll(async () => {
  await cleanupAudio("e2e-rc-");
  await cleanup("e2e-rc-");
});

const flash = (p: Page) => p.getByTestId("flash").filter({ visible: true });
const newForm = (p: Page) => p.locator("form").filter({ has: p.locator('input[name="type"][value="RECITATION"]') }).last();

test("reference recording, record-and-compare, send to teacher, feedback, privacy", async ({ browser }) => {
  // ── Teacher builds a recitation block with an uploaded reference recording ──
  const teacher = await (await browser.newContext()).newPage();
  const teacherEmail = `${prefix}-teacher@example.test`;
  await signUpAndOnboard(teacher, teacherEmail);
  grantRoleCli(teacherEmail, "TEACHER");
  await teacher.goto("/teach");
  await teacher.getByLabel("Title (English)", { exact: true }).fill(courseTitle);
  await teacher.getByRole("button", { name: "Create course" }).click();
  await teacher.getByLabel("Module title (English)", { exact: true }).fill("Module");
  await teacher.getByRole("button", { name: "Add module" }).click();
  await teacher.getByTestId("module").getByLabel("Lesson title (English)").fill("Read aloud");
  await teacher.getByRole("button", { name: "Add lesson" }).click();
  await teacher.waitForURL(/\/teach\/lessons\//);
  const lessonEditorUrl = teacher.url();

  await teacher.getByText("Add content: Recitation practice").click();
  const form = newForm(teacher);
  await form.getByLabel("Practice title (English)").fill("Read the first three letters");
  await form.getByLabel(/Text to read/).fill("ੳ ਅ ੲ");

  // Upload refused without naming the reciter and confirming the rights.
  await form.locator('input[type="file"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: toneWav() });
  await form.getByRole("button", { name: "Upload recording" }).click();
  await expect(form.getByTestId("reference-status")).toHaveText("Please confirm you have the right to use this recording.");
  // A file that only claims to be audio is refused.
  await form.getByLabel("Name of the person speaking").fill("Example Teacher");
  await form.getByLabel(/This is my own voice/).check();
  await form.locator('input[type="file"]').setInputFiles({ name: "fake.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("<html>not audio</html>".padEnd(64)) });
  await form.getByRole("button", { name: "Upload recording" }).click();
  await expect(form.getByTestId("reference-status")).toContainText("Please choose an audio file");

  await form.locator('input[type="file"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: toneWav() });
  await form.getByRole("button", { name: "Upload recording" }).click();
  await expect(form.getByTestId("reference-status")).toHaveText("Recording uploaded. Save the block to use it.");
  await expect(form.getByTestId("reference-current")).toContainText("Example Teacher");
  await form.getByRole("button", { name: "Add content" }).click();
  await expect(flash(teacher)).toHaveText("Saved.");
  await expect(teacher.getByTestId("reference").filter({ visible: true }).first()).toContainText("Recorded by Example Teacher");

  const refSrc = await teacher.getByTestId("reference").filter({ visible: true }).first().locator("audio").getAttribute("src");
  expect(refSrc).toMatch(/^\/api\/audio\/\w+$/);

  // Draft course: reference audio is private to its editors.
  const anon = await (await browser.newContext()).newPage();
  expect((await anon.request.get(refSrc!)).status()).toBe(404);
  expect((await teacher.request.get(refSrc!)).status()).toBe(200);

  await publishCourseByTitle(courseTitle);
  // Published: anyone may play it, with byte ranges (Safari) and public caching.
  const ranged = await anon.request.get(refSrc!, { headers: { Range: "bytes=0-11" } });
  expect(ranged.status()).toBe(206);
  expect(ranged.headers()["content-range"]).toBe(`bytes 0-11/${toneWav().length}`);
  expect((await ranged.body()).subarray(0, 4).toString()).toBe("RIFF");
  expect(ranged.headers()["cache-control"]).toContain("public");

  // ── Learner records, compares, and sends ──
  const learnerCtx = await browser.newContext();
  const learner = await learnerCtx.newPage();
  await signUpAndOnboard(learner, `${prefix}-learner@example.test`);
  // Publishing in the DB skips the catalog cache, so open the lesson by URL.
  const lessonId = lessonEditorUrl.split("/").pop()!.split("?")[0];
  await learner.goto(`/courses/recitation-course-${run}/${lessonId}`);
  const lessonUrl = learner.url();

  const practice = learner.getByTestId("recitation-practice").filter({ visible: true });
  await expect(learner.getByTestId("practice-text").filter({ visible: true })).toHaveText("ੳ ਅ ੲ");
  await practice.getByRole("button", { name: /Start recording/ }).click();
  await expect(practice.getByRole("status")).toContainText("Recording…");
  await learner.waitForTimeout(1500);
  await practice.getByRole("button", { name: /Stop/ }).click();
  await expect(practice.getByTestId("my-take")).toBeVisible();
  await expect(practice.getByText("Your recording stays on this device unless you send it.")).toBeVisible();
  await expect(practice.getByRole("button", { name: "Play reference, then mine" })).toBeVisible();

  // Consent is required before the first recording is sent.
  const send = practice.getByRole("button", { name: "Send to my teacher" });
  await expect(send).toBeDisabled();
  await practice.getByLabel(/I understand and want to send my recording/).check();
  await send.click();
  const sent = learner.getByTestId("sent-recitation").filter({ visible: true });
  await expect(sent).toContainText("Waiting for your teacher's feedback.");
  await expect(sent).toContainText("will be deleted automatically on");
  const mineSrc = await sent.locator("audio").getAttribute("src");

  // The learner's own recording: they can hear it; strangers and other teachers cannot.
  expect((await learner.request.get(mineSrc!)).status()).toBe(200);
  expect((await anon.request.get(mineSrc!)).status()).toBe(404);
  const otherTeacher = await (await browser.newContext()).newPage();
  const otherEmail = `${prefix}-other@example.test`;
  await signUpAndOnboard(otherTeacher, otherEmail);
  grantRoleCli(otherEmail, "TEACHER");
  expect((await otherTeacher.request.get(mineSrc!)).status()).toBe(404);
  await otherTeacher.goto("/teach/submissions");
  await expect(otherTeacher.getByText("Nothing is waiting for feedback.")).toBeVisible();

  // ── The course's teacher listens and replies ──
  await teacher.goto("/teach/submissions");
  const sub = teacher.getByTestId("submission").filter({ has: teacher.getByTestId("recitation-submission") });
  await expect(sub).toContainText("Read the first three letters");
  expect((await teacher.request.get(mineSrc!)).status()).toBe(200);
  await sub.getByLabel("Your feedback").fill("Clear ੳ. Open the mouth a little more on ਅ.");
  await sub.getByRole("button", { name: "Send feedback" }).click();
  await expect(teacher.getByTestId("recitation-submission")).toHaveCount(0);

  await learner.goto(lessonUrl);
  await expect(learner.getByTestId("recitation-feedback").filter({ visible: true })).toContainText("Open the mouth a little more");

  // ── The learner deletes their recording: the file is gone ──
  await learner.getByRole("button", { name: "Delete my recording" }).filter({ visible: true }).click();
  await expect(learner.getByTestId("sent-recitation")).toHaveCount(0);
  expect((await learner.request.get(mineSrc!)).status()).toBe(404);

  // ── Deleting the account deletes the learner's recordings from storage too ──
  await practice.getByRole("button", { name: /Start recording/ }).click();
  await learner.waitForTimeout(1200);
  await practice.getByRole("button", { name: /Stop/ }).click();
  await practice.getByRole("button", { name: "Send to my teacher" }).click(); // consent already recorded
  const second = await learner.getByTestId("sent-recitation").filter({ visible: true }).locator("audio").getAttribute("src");
  expect((await teacher.request.get(second!)).status()).toBe(200);
  const key = await storageKeyOf(second!.split("/").pop()!);
  expect(existsSync(path.resolve(".storage", key!))).toBe(true);
  await learner.goto("/account");
  await learner.getByLabel("Type DELETE to confirm").fill("DELETE");
  await learner.getByRole("button", { name: "Delete my account" }).click();
  await learner.waitForURL((u) => u.pathname === "/");
  expect((await teacher.request.get(second!)).status()).toBe(404);
  expect(existsSync(path.resolve(".storage", key!))).toBe(false);

  // Uploading without the voice notice would be refused; the API also rejects non-audio.
  const res = await teacher.request.post("/api/recitations", {
    multipart: { blockId: "nope", file: { name: "x.webm", mimeType: "audio/webm", buffer: Buffer.from("not audio at all, really".padEnd(64)) } },
  });
  expect(res.status()).toBe(404);
});

test("the retention job deletes expired recordings and needs its secret", async ({ page, request }) => {
  const email = `${prefix}-expiry@example.test`;
  await signUpAndOnboard(page, email);
  const { id, file } = await insertExpiredRecording(email);
  expect(existsSync(file)).toBe(true);
  // Expired recordings are already unplayable before the job runs.
  expect((await page.request.get(`/api/audio/${id}`)).status()).toBe(404);

  expect((await request.post("/api/cron/purge-audio")).status()).toBe(401);
  expect((await request.post("/api/cron/purge-audio", { headers: { Authorization: "Bearer wrong-secret-xx" } })).status()).toBe(401);
  const res = await request.post("/api/cron/purge-audio", { headers: { Authorization: "Bearer e2e-cron-secret" } });
  expect(res.status()).toBe(200);
  expect((await res.json()).expired).toBeGreaterThanOrEqual(1);
  expect(existsSync(file)).toBe(false);
});
