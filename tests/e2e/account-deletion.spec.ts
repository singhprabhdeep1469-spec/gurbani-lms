import { expect, test } from "@playwright/test";
import { cleanup, courseOwnership, insertOwnedCourses, removeAudioRows, removeCourses } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-del-${run}`;
let ids: Awaited<ReturnType<typeof insertOwnedCourses>>;

test.afterAll(async () => {
  if (ids) {
    await removeCourses([ids.draft, ids.published, ids.revising]);
    await removeAudioRows([ids.audio]);
  }
  await cleanup("e2e-del-");
});

test("a teacher who owns courses can delete their account", async ({ page }) => {
  const email = `${prefix}-teacher@example.test`;
  await signUpAndOnboard(page, email);
  grantRoleCli(email, "TEACHER");
  const teacherName = `Departing Teacher ${run}`;
  ids = await insertOwnedCourses(run, email, `${prefix}-learner@example.test`, teacherName);

  // Before: learners see the teacher named on the reference recording (this also fills the page cache).
  await page.goto(`/courses/${ids.published}/${ids.lesson}`);
  await expect(page.getByTestId("reference").filter({ visible: true }).first()).toContainText(`Recorded by ${teacherName}`);

  // The account page says what will happen to each course before anything is deleted.
  await page.goto("/account");
  await expect(page.getByTestId("courses-removed")).toHaveText(`Draft ${run}`);
  // A course under revision is not published, but a learner is enrolled: it is kept too.
  await expect(page.getByTestId("courses-kept").getByRole("listitem")).toHaveText([`Published ${run}`, `Revising ${run}`]);

  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  // Draft gone; published course stays for its learner, with no owner; review history kept without the name.
  const after = await courseOwnership(ids);
  expect(after.draft).toBe(0);
  expect(after.published).toEqual({ ownerId: null, status: "PUBLISHED" });
  expect(after.review).toEqual({ submittedById: null });
  expect(after.revising).toEqual({ ownerId: null, status: "DRAFT" });
  expect(after.enrolments).toBe(2);
  // The reference recording stays for learners, without the teacher's name.
  expect(after.audio).toEqual({ reciter: null, uploadedById: null });
  expect(after.blockReciter).toEqual({ reciter: null });
  await page.goto(`/courses/${ids.published}`);
  await expect(page.getByRole("heading", { level: 1, name: `Published ${run}` })).toBeVisible();
  await page.goto(`/courses/${ids.published}/${ids.lesson}`);
  await expect(page.getByTestId("reference").filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(teacherName);
  await expect(page.locator("body")).not.toContainText("Recorded by");
});
