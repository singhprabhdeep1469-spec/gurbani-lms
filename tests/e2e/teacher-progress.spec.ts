import { expect, test } from "@playwright/test";
import { addQuizBlock, cleanup, insertPublishedCourse, setUpLearner } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-tp-${run}`;
const ownerEmail = `${prefix}-owner@example.test`;
let ids: Awaited<ReturnType<typeof insertPublishedCourse>>;
let quizId: string;

test.beforeAll(async () => {
  ids = await insertPublishedCourse(`tp${run}`, ownerEmail);
  quizId = await addQuizBlock(ids.lesson2, "Check-in quiz");
});
test.afterAll(() => cleanup("e2e-tp-"));

test("a teacher sees progress in their own course only; learners are told", async ({ browser }) => {
  // Learner 1 joins through the page and sees the notice where they enrol and complete.
  const zCtx = await browser.newContext();
  const z = await zCtx.newPage();
  const zEmail = `${prefix}-zora@example.test`;
  await signUpAndOnboard(z, zEmail);
  await z.goto(`/courses/${ids.slug}`);
  await expect(z.getByText("The course teacher can see which lessons you complete")).toBeVisible();
  await z.getByRole("button", { name: "Add to my learning" }).click();
  await z.goto(`/courses/${ids.slug}/${ids.lesson1}`);
  await expect(z.getByText("The course teacher can see which lessons you complete")).toBeVisible();
  await z.getByRole("button", { name: "Mark lesson as complete" }).click();
  await expect(z.getByTestId("lesson-complete").filter({ visible: true })).toBeVisible();
  await setUpLearner(zEmail, "Zorawar", ids.course, [[quizId, 0.5], [quizId, 1]]);

  // Learner 2: enrolled, nothing done, no name (shown with a masked email).
  const aCtx = await browser.newContext();
  const a = await aCtx.newPage();
  const aEmail = `${prefix}-amrit@example.test`;
  await signUpAndOnboard(a, aEmail);
  await setUpLearner(aEmail, "", ids.course);

  // The owner signs in and opens the progress page from their course.
  const tCtx = await browser.newContext();
  const teacher = await tCtx.newPage();
  await signUpAndOnboard(teacher, ownerEmail);
  grantRoleCli(ownerEmail, "TEACHER");
  await teacher.goto(`/teach/courses/${ids.course}`);
  await teacher.getByRole("link", { name: "Learners", exact: true }).click();
  await expect(teacher.getByRole("heading", { level: 1, name: "Learners' progress" })).toBeVisible();
  await expect(teacher.getByTestId("progress-summary")).toHaveText("2 learners · 0 have completed every lesson");
  await expect(teacher.getByTestId("by-lesson").getByRole("row", { name: /Lesson 1/ })).toContainText("1 of 2");
  await expect(teacher.getByTestId("by-quiz").getByRole("row", { name: /Check-in quiz/ })).toContainText("1 of 2");
  await expect(teacher.getByTestId("by-quiz").getByRole("row", { name: /Check-in quiz/ })).toContainText("100%");

  // Learners by name (a masked email when there's no name), not by progress.
  const rows = teacher.getByTestId("learner-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText(`e•••@example.test`);
  await expect(rows.nth(0)).toContainText("0 of 2");
  await expect(rows.nth(1)).toContainText("Zorawar");
  await expect(rows.nth(1)).toContainText("1 of 2");
  await expect(rows.nth(1)).toContainText("100%");
  await expect(teacher.getByText(aEmail)).toHaveCount(0);
  await expect(teacher.getByText(zEmail)).toHaveCount(0);

  // Another teacher can't see it.
  const otherCtx = await browser.newContext();
  const other = await otherCtx.newPage();
  const otherEmail = `${prefix}-other@example.test`;
  await signUpAndOnboard(other, otherEmail);
  grantRoleCli(otherEmail, "TEACHER");
  await other.goto(`/teach/courses/${ids.course}/learners`);
  await expect(other.getByText("This page could not be found.")).toBeVisible();
  await expect(other.getByTestId("by-learner")).toHaveCount(0);

  for (const c of [zCtx, aCtx, tCtx, otherCtx]) await c.close();
});
