import { expect, test, type Page } from "@playwright/test";
import { cleanup, FIXTURE, insertFixtureLine, removeFixtureLine } from "./fixtures";
import { readFile } from "node:fs/promises";
import { grantRoleCli, mailFile, signUpAndOnboard } from "./helpers";

const run = Date.now();
const prefix = `e2e-cb-${run}`;
const teacherEmail = `${prefix}-teacher@example.test`;
const reviewerEmail = `${prefix}-reviewer@example.test`;
const courseTitle = `E2E Course ${run}`;

test.beforeAll(insertFixtureLine);
test.afterAll(async () => {
  await cleanup("e2e-cb-");
  await removeFixtureLine();
});

async function fillLocalized(page: Page, label: string, value: string) {
  await page.getByLabel(label, { exact: true }).first().fill(value);
}

test("teacher builds a course, reviewer approves it, learners can read it", async ({ browser }) => {
  // ── Teacher ──
  const teacher = await (await browser.newContext()).newPage();
  await signUpAndOnboard(teacher, teacherEmail);
  await expect(teacher.getByRole("link", { name: "Teach" })).toHaveCount(0);
  grantRoleCli(teacherEmail, "TEACHER");

  // Templates can be copied, but their placeholder notes block submission.
  await teacher.goto("/teach");
  await expect(teacher.getByTestId("template")).toHaveCount(7);
  await teacher.getByTestId("template").first().getByRole("button", { name: "Copy this template" }).click();
  await expect(teacher.getByTestId("course-status")).toHaveText("Draft");
  await teacher.getByRole("button", { name: "Submit for review" }).click();
  await expect(teacher.getByTestId("flash").filter({ visible: true })).toContainText("template notes to replace");

  // New course from scratch.
  await teacher.goto("/teach");
  await fillLocalized(teacher, "Title (English)", courseTitle);
  await fillLocalized(teacher, "Summary (English, optional)", "A short test course.");
  await teacher.getByRole("button", { name: "Create course" }).click();
  await expect(teacher.getByRole("heading", { level: 1 })).toHaveText(courseTitle);

  await fillLocalized(teacher, "Module title (English)", "First module");
  await teacher.getByRole("button", { name: "Add module" }).click();
  await expect(teacher.getByTestId("module")).toHaveCount(1);
  await teacher.getByTestId("module").getByLabel("Lesson title (English)").fill("First lesson");
  await teacher.getByRole("button", { name: "Add lesson" }).click();
  await expect(teacher.getByRole("heading", { level: 1 })).toHaveText("First lesson");

  // Commentary text block.
  await teacher.getByText("Add content: Text").click();
  const textForm = teacher.locator("form").filter({ has: teacher.locator('input[name="type"][value="TEXT"]') }).last();
  await textForm.getByLabel("Commentary").check();
  await textForm.getByLabel("Text (English)").fill("This is the teacher's explanation.");
  await textForm.getByRole("button", { name: "Add content" }).click();
  await expect(teacher.getByTestId("editor-block")).toHaveCount(1);

  // Gurbani passage: unknown ids are refused, verified lines are accepted.
  const addShabad = async (ids: string) => {
    await teacher.getByText("Add content: Gurbani passage").click();
    const form = teacher.locator("form").filter({ has: teacher.locator('input[name="type"][value="SHABAD"]') }).last();
    await form.getByLabel("Gurbani line ids").fill(ids);
    await form.getByRole("button", { name: "Add content" }).click();
  };
  await addShabad("banidb:doesnotexist");
  await expect(teacher.getByTestId("flash").filter({ visible: true })).toContainText("not in the verified Gurbani library");
  await addShabad(FIXTURE.lineId);
  await expect(teacher.getByTestId("editor-block")).toHaveCount(2);
  await expect(teacher.getByText(FIXTURE.text)).toBeVisible();

  // Submit; the author cannot review their own course even with the reviewer role.
  await teacher.getByRole("link", { name: courseTitle }).click();
  await teacher.getByRole("button", { name: "Submit for review" }).click();
  await expect(teacher.getByTestId("course-status")).toHaveText("In review");
  const courseUrl = teacher.url().split("?")[0];
  const courseId = courseUrl.split("/").pop()!;
  grantRoleCli(teacherEmail, "REVIEWER");
  await teacher.goto("/review");
  await expect(teacher.getByRole("link", { name: courseTitle })).toHaveCount(0);
  await teacher.goto(`/review/${courseId}`);
  await expect(teacher.getByText("You wrote this course")).toBeVisible();

  // ── Reviewer ──
  const reviewer = await (await browser.newContext()).newPage();
  await signUpAndOnboard(reviewer, reviewerEmail);
  grantRoleCli(reviewerEmail, "REVIEWER");
  await reviewer.goto("/review");
  await reviewer.getByRole("link", { name: courseTitle }).click();
  await expect(reviewer.getByText("Commentary").first()).toBeVisible();
  await reviewer.getByRole("button", { name: "Request changes" }).click();
  await expect(reviewer.getByTestId("flash").filter({ visible: true })).toContainText("explain what needs to change");
  await reviewer.getByLabel("Notes for the author").fill("Please add a summary sentence.");
  await reviewer.getByRole("button", { name: "Request changes" }).click();
  await expect(reviewer).toHaveURL(/\/review\?msg=changes-requested/);
  const teacherMail = () => readFile(mailFile(teacherEmail), "utf8").catch(() => "");
  await expect.poll(teacherMail).toContain(`Changes requested: ${courseTitle}`);
  expect(await teacherMail()).toContain("Notes from the reviewer:\nPlease add a summary sentence.");

  // Teacher sees the notes, resubmits; reviewer approves.
  await teacher.goto(courseUrl);
  await expect(teacher.getByTestId("course-status")).toHaveText("Draft");
  await expect(teacher.getByText("Please add a summary sentence.")).toBeVisible();
  await teacher.getByRole("button", { name: "Submit for review" }).click();
  await expect(teacher.getByTestId("course-status")).toHaveText("In review");

  await reviewer.goto(`/review/${courseId}`);
  await reviewer.getByRole("button", { name: "Approve and publish" }).click();
  await expect(reviewer).toHaveURL(/\/review\?msg=approved/);
  await expect.poll(teacherMail).toContain(`Your course is published: ${courseTitle}`);

  // ── Anonymous learner ──
  const learner = await (await browser.newContext()).newPage();
  await learner.goto("/courses");
  await learner.getByRole("link", { name: courseTitle }).click();
  await learner.getByRole("link", { name: "Start" }).click();
  await expect(learner.getByRole("heading", { level: 1 })).toHaveText("First lesson");
  await expect(learner.getByTestId("block")).toHaveCount(2);
  await expect(learner.getByText(/^Commentary:/)).toBeVisible();
  await expect(learner.getByText(/^Gurbani:/)).toBeVisible();
  await expect(learner.getByText(FIXTURE.text)).toBeVisible();
  await expect(learner.getByText(`Ang ${FIXTURE.ang}`)).toBeVisible();

  // Revising unpublishes it.
  await teacher.goto(courseUrl);
  await teacher.getByRole("button", { name: "Revise (unpublish)" }).click();
  await expect(teacher.getByTestId("course-status")).toHaveText("Draft");
  await learner.goto("/courses");
  await expect(learner.getByRole("link", { name: courseTitle })).toHaveCount(0);
});

test("students cannot open teaching or review pages", async ({ page }) => {
  await signUpAndOnboard(page, `${prefix}-student@example.test`);
  for (const path of ["/teach", "/review"]) {
    await page.goto(path);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  }
});
