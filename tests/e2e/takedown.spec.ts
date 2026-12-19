import { expect, test } from "@playwright/test";
import { generateVerificationCode } from "../../src/lib/certificates";
import { auditActions, cleanup, enrolWithCertificate, insertPublishedCourse, setUserLocale } from "./fixtures";
import { readFile } from "node:fs/promises";
import { grantRoleCli, mailFile, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-td-${run}`;
const code = generateVerificationCode();
let ids: Awaited<ReturnType<typeof insertPublishedCourse>>;

const ownerEmail = `${prefix}-owner@example.test`;
const ownerMail = () => readFile(mailFile(ownerEmail), "utf8").catch(() => "");

test.beforeAll(async () => {
  ids = await insertPublishedCourse(`td${run}`, ownerEmail);
  await setUserLocale(ownerEmail, "pa");
});
test.afterAll(() => cleanup("e2e-td-"));

test("a platform admin takes a course down and puts it back; learners keep their certificate", async ({ browser }) => {
  const title = `Progress course td${run}`;

  // A learner with a certificate, who has also saved the course for offline use.
  const learnerCtx = await browser.newContext();
  const learner = await learnerCtx.newPage();
  const learnerEmail = `${prefix}-learner@example.test`;
  await signUpAndOnboard(learner, learnerEmail);
  await enrolWithCertificate(learnerEmail, ids.course, code);
  await learner.goto(`/courses/${ids.slug}`);
  await learner.evaluate(() => navigator.serviceWorker.ready);
  await learner.getByRole("button", { name: "Save for offline" }).click();
  await expect(learner.getByTestId("offline-saved")).toBeVisible();

  // Not an admin: the tool doesn't exist for them.
  // (Pages stream, so "not found" can arrive with a 200 status: check what is shown.)
  await learner.goto("/admin/courses");
  await expect(learner.getByText("This page could not be found.")).toBeVisible();
  await expect(learner.getByRole("button", { name: "Take down" })).toHaveCount(0);

  // The admin takes it down; a reason is required.
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const adminEmail = `${prefix}-admin@example.test`;
  await signUpAndOnboard(admin, adminEmail);
  grantRoleCli(adminEmail, "SUPER_ADMIN");
  await admin.goto("/admin/users");
  await admin.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Courses" }).click();
  const row = admin.getByTestId("admin-course").filter({ hasText: title });
  await expect(row).toContainText("1 learners · 1 certificates");
  await row.getByRole("button", { name: "Take down" }).click();
  await expect(admin.getByTestId("admin-msg")).toHaveCount(0); // blocked by the required reason
  await row.getByLabel(`Reason (private): ${title}`).fill("Wrong translation attribution in lesson 2");
  await row.getByLabel(`Message to the course owner (optional, sent by email): ${title}`).fill("Please check who translated lesson 2.");
  await row.getByRole("button", { name: "Take down" }).click();
  await expect(admin.getByTestId("admin-msg")).toHaveText("Course taken down. Learners can no longer open it.");

  // The owner is emailed in their language (Punjabi, with English underneath), with the
  // admin's message but never the private reason.
  await expect.poll(ownerMail).toContain("ਤੁਹਾਡਾ ਕੋਰਸ ਹਟਾ ਦਿੱਤਾ ਗਿਆ");
  const downMail = await ownerMail();
  expect(downMail).toContain("Your course was taken down");
  expect(downMail).toContain("Please check who translated lesson 2.");
  expect(downMail).toContain(`/teach/courses/${ids.course}`);
  expect(downMail).not.toContain("Wrong translation attribution");
  await expect(admin.getByTestId("admin-course").filter({ hasText: title })).toHaveCount(0);
  await admin.getByRole("link", { name: "Taken down" }).click();
  await expect(admin.getByTestId("admin-course").filter({ hasText: title })).toContainText("Wrong translation attribution in lesson 2");

  // Learners can't open it, and it's gone from the catalog.
  await learner.goto(`/courses/${ids.slug}/${ids.lesson1}`);
  await expect(learner.getByText("This page could not be found.")).toBeVisible();
  await expect(learner.getByText("Teaching text 1")).toHaveCount(0);
  await learner.goto("/courses");
  await expect(learner.getByRole("link", { name: title })).toHaveCount(0);

  // The certificate is kept, still verifies, and is reachable from the dashboard.
  await learner.goto("/dashboard");
  await learner.getByTestId("unavailable-certificates").getByRole("link", { name: title }).click();
  await expect(learner.getByTestId("course-unavailable")).toBeVisible();
  await expect(learner.getByTestId("certificate-issued")).toContainText(code);
  await learner.goto(`/verify/${code}`);
  await expect(learner.getByText("Valid certificate")).toBeVisible();

  // The saved offline copy is removed once the device checks back with the server.
  await learner.evaluate(() => localStorage.removeItem("gl-offline-pruned-at"));
  await learner.goto("/dashboard");
  await expect
    .poll(() => learner.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("gl-course:"))))
    .toEqual([]);

  // Put back: published again, without a new review.
  await admin.getByTestId("admin-course").filter({ hasText: title }).getByRole("button", { name: "Put back" }).click();
  await expect(admin.getByTestId("admin-msg")).toHaveText("The course is published again.");
  await expect.poll(ownerMail).toContain("ਤੁਹਾਡਾ ਕੋਰਸ ਦੁਬਾਰਾ ਪ੍ਰਕਾਸ਼ਿਤ ਹੋ ਗਿਆ");
  await learner.goto(`/courses/${ids.slug}`);
  await expect(learner.getByRole("heading", { level: 1, name: title })).toBeVisible();

  const log = await auditActions(ids.course);
  expect(log.map((l) => l.action)).toEqual(["course.takeDown", "course.restore"]);
  expect(log[0].meta).toEqual({ reason: "Wrong translation attribution in lesson 2", ownerMessage: "Please check who translated lesson 2." });
  await learnerCtx.close();
  await adminCtx.close();
});
