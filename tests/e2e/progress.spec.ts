import { expect, test } from "@playwright/test";
import { cleanup, insertPublishedCourse } from "./fixtures";
import { signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-pg-${run}`;
let ids: Awaited<ReturnType<typeof insertPublishedCourse>>;

test.beforeAll(async () => {
  ids = await insertPublishedCourse(run, `${prefix}-owner@example.test`);
});
test.afterAll(() => cleanup("e2e-pg-"));

test.use({ timezoneId: "Asia/Kolkata" });

test("enrol, complete lessons, streak, and offline sync API", async ({ page }) => {
  // Anonymous learners can read but are invited to sign in to save progress.
  await page.goto(`/courses/${ids.slug}/${ids.lesson1}`);
  await expect(page.getByText("Teaching text 1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to save your progress" })).toBeVisible();

  await signUpAndOnboard(page, `${prefix}-learner@example.test`);
  await expect(page.getByTestId("rhythm")).toContainText("Start today");

  // Enrol from the course page.
  await page.goto(`/courses/${ids.slug}`);
  await page.getByRole("button", { name: "Add to my learning" }).click();
  await expect(page.getByTestId("course-progress")).toContainText("0 of 2 lessons complete");

  // Complete lesson 1.
  await page.goto(`/courses/${ids.slug}/${ids.lesson1}`);
  await page.getByRole("button", { name: "Mark lesson as complete" }).click();
  await expect(page.getByTestId("lesson-complete").filter({ visible: true })).toBeVisible();
  await page.goto(`/courses/${ids.slug}`);
  await expect(page.getByTestId("course-progress")).toContainText("1 of 2 lessons complete");
  await expect(page.getByRole("link", { name: "Continue: Lesson 2" })).toBeVisible();
  await expect(page.getByTestId("lesson-done")).toHaveCount(1);

  // Complete lesson 2 → course complete; dashboard shows it and a 1-day rhythm.
  await page.getByRole("link", { name: "Continue: Lesson 2" }).click();
  await page.getByRole("button", { name: "Mark lesson as complete" }).click();
  await expect(page.getByTestId("lesson-complete").filter({ visible: true })).toBeVisible();
  await page.goto(`/courses/${ids.slug}`);
  await expect(page.getByText("You have completed this course.")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByTestId("enrolled-course")).toContainText("Completed");
  await expect(page.getByTestId("rhythm")).toContainText("1 day in a row");

  // Undo lesson 2.
  await page.goto(`/courses/${ids.slug}/${ids.lesson2}`);
  await page.getByRole("button", { name: "Mark as not complete" }).click();
  await expect(page.getByRole("button", { name: "Mark lesson as complete" }).filter({ visible: true })).toBeVisible();

  // Offline sync API: batched, idempotent, per-op results.
  const ops = [
    { clientOpId: "op-1", type: "lesson.complete", lessonId: ids.lesson2, at: new Date().toISOString(), timeZone: "Asia/Kolkata" },
    { clientOpId: "op-2", type: "lesson.complete", lessonId: "does-not-exist", at: new Date().toISOString() },
  ];
  for (let i = 0; i < 2; i++) {
    const res = await page.request.post("/api/progress", { data: { ops } });
    expect(res.ok()).toBe(true);
    expect((await res.json()).results).toEqual([
      { clientOpId: "op-1", ok: true },
      { clientOpId: "op-2", ok: false, error: "Lesson not available" },
    ]);
  }
  await page.goto(`/courses/${ids.slug}`);
  await expect(page.getByTestId("course-progress")).toContainText("2 of 2 lessons complete");

  const crossSite = await page.request.post("/api/progress", { data: { ops }, headers: { Origin: "https://evil.example" } });
  expect(crossSite.status()).toBe(403);
  const anon = await page.context().browser()!.newContext();
  expect((await anon.request.post("http://localhost:3100/api/progress", { data: { ops } })).status()).toBe(401);
});

test("Sehaj Paath tracker", async ({ page }) => {
  await signUpAndOnboard(page, `${prefix}-paath@example.test`);
  await page.goto("/sehaj-paath");
  await page.getByLabel("Target date (optional)").fill("2027-12-31");
  await page.getByRole("button", { name: "Begin a Sehaj Paath" }).click();
  await expect(page.getByTestId("next-ang")).toHaveText("Next Ang to read: 1");

  await page.getByRole("button", { name: "I have read Ang 1" }).click();
  await expect(page.getByTestId("next-ang")).toHaveText("Next Ang to read: 2");
  await page.getByLabel("Record Angs read").fill("2-5");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByTestId("read-ranges")).toHaveText("1–5");
  await expect(page.getByText("5 of 1430 Angs read")).toBeVisible();
  await expect(page.getByText(/To finish by 2027-12-31, read about \d+ Angs a day/)).toBeVisible();

  await page.getByLabel("Record Angs read").fill("1-500");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByTestId("flash")).toContainText("between 1 and 1430");

  await page.getByRole("button", { name: "Undo Ang 5" }).click();
  await expect(page.getByTestId("read-ranges")).toHaveText("1–4");

  // Ang reads also sync through the offline API.
  const res = await page.request.post("/api/progress", {
    data: { ops: [{ clientOpId: "a-10", type: "ang.read", ang: 10, at: new Date().toISOString() }] },
  });
  expect((await res.json()).results[0].ok).toBe(true);
  await page.goto("/sehaj-paath");
  await expect(page.getByTestId("read-ranges")).toHaveText("1–4, 10");

  // Readings are included in the learner's data export.
  const exported = await (await page.request.get("/api/account/export")).json();
  expect(exported.data.sehajPaaths[0].readings).toHaveLength(5);
});
