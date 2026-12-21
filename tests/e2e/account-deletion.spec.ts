import { expect, test } from "@playwright/test";
import { cleanup, courseOwnership, insertOwnedCourses, removeCourses } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-del-${run}`;
let ids: Awaited<ReturnType<typeof insertOwnedCourses>>;

test.afterAll(async () => {
  if (ids) await removeCourses([ids.draft, ids.published]);
  await cleanup("e2e-del-");
});

test("a teacher who owns courses can delete their account", async ({ page }) => {
  const email = `${prefix}-teacher@example.test`;
  await signUpAndOnboard(page, email);
  grantRoleCli(email, "TEACHER");
  ids = await insertOwnedCourses(run, email, `${prefix}-learner@example.test`);

  // The account page says what will happen to each course before anything is deleted.
  await page.goto("/account");
  await expect(page.getByTestId("courses-removed")).toHaveText(`Draft ${run}`);
  await expect(page.getByTestId("courses-kept")).toHaveText(`Published ${run}`);

  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  // Draft gone; published course stays for its learner, with no owner; review history kept without the name.
  const after = await courseOwnership(ids);
  expect(after.draft).toBe(0);
  expect(after.published).toEqual({ ownerId: null, status: "PUBLISHED" });
  expect(after.review).toEqual({ submittedById: null });
  expect(after.enrolments).toBe(1);
  await page.goto(`/courses/${ids.published}`);
  await expect(page.getByRole("heading", { level: 1, name: `Published ${run}` })).toBeVisible();
});
