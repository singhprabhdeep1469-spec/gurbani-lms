import { expect, test } from "@playwright/test";
import { addMcqQuiz, cleanup, insertPublishedCourse } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-cert-${run}`;
const ownerEmail = `${prefix}-owner@example.test`;
let ids: Awaited<ReturnType<typeof insertPublishedCourse>>;

test.beforeAll(async () => {
  ids = await insertPublishedCourse(`cert${run}`, ownerEmail);
  await addMcqQuiz(ids.lesson2);
});
test.afterAll(() => cleanup("e2e-cert-"));

test("earn, verify, download and revoke a certificate", async ({ page, browser }) => {
  await signUpAndOnboard(page, `${prefix}-learner@example.test`);

  // Not eligible yet: lists what is left.
  await page.goto(`/certificates/${ids.course}`);
  await expect(page.getByTestId("certificate-not-yet")).toContainText("Lesson 1");
  await expect(page.getByTestId("certificate-not-yet")).toContainText("not tried yet");

  // Finish both lessons, but fail the quiz first.
  for (const lesson of [ids.lesson1, ids.lesson2]) {
    await page.goto(`/courses/${ids.slug}/${lesson}`);
    await page.getByRole("button", { name: "Mark lesson as complete" }).click();
    await expect(page.getByTestId("lesson-complete").filter({ visible: true })).toBeVisible();
  }
  await page.getByRole("radio", { name: "Alpha", exact: true }).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Check my answers" }).filter({ visible: true }).click();
  await page.goto(`/certificates/${ids.course}`);
  await expect(page.getByTestId("certificate-not-yet")).toContainText("0%");
  await expect(page.getByTestId("certificate-not-yet")).not.toContainText("Lesson 1");

  // Pass the quiz → the course page offers the certificate.
  await page.goto(`/courses/${ids.slug}/${ids.lesson2}`);
  await page.getByRole("radio", { name: "Beta", exact: true }).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Check my answers" }).filter({ visible: true }).click();
  await page.goto(`/courses/${ids.slug}`);
  await page.getByTestId("certificate-link").click();

  // A name with markup is refused server-side (bypassing the browser's own checks).
  await page.getByLabel("Name to print on the certificate").fill("<b>Bad</b>");
  await page.getByLabel(/I understand that the name/).check();
  await page.locator("form").filter({ visible: true, has: page.getByLabel("Name to print on the certificate") }).evaluate((f) => f.setAttribute("novalidate", ""));
  await page.getByRole("button", { name: "Make my certificate" }).click();
  await expect(page.getByTestId("certificate-error")).toContainText("2–80 letters");

  await page.getByLabel("Name to print on the certificate").fill("Harpreet Kaur");
  await page.getByLabel(/I understand that the name/).check();
  await page.getByRole("button", { name: "Make my certificate" }).click();
  await expect(page.getByTestId("certificate-issued")).toBeVisible();
  const code = (await page.getByTestId("certificate-issued").locator(".font-mono").textContent())!.trim();
  expect(code).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);

  // Anyone can verify, without signing in; typed codes are normalised.
  const anon = await browser.newPage();
  await anon.goto(`/verify?code=${code.toLowerCase().replace(/-/g, "+")}`);
  await expect(anon).toHaveURL(new RegExp(`/verify/${code}$`));
  await expect(anon.getByTestId("verify-result")).toContainText("Valid certificate");
  await expect(anon.getByTestId("certificate-name")).toHaveText("Harpreet Kaur");
  await expect(anon.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(anon.getByTestId("certificate")).not.toContainText("example.test"); // no email

  const pdf = await anon.request.get(`/api/certificates/${code}/pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await anon.goto("/verify?code=AAAA-AAAA-AAAA");
  await expect(anon.getByTestId("verify-result")).toContainText("No certificate has this code");
  await anon.goto("/verify?code=hello");
  await expect(anon.getByTestId("verify-error")).toBeVisible();

  // The course owner (a teacher) revokes it; the public page then says so and the PDF is gone.
  grantRoleCli(ownerEmail, "TEACHER");
  const teacher = await browser.newPage();
  await signUpAndOnboard(teacher, ownerEmail);
  await teacher.goto(`/teach/courses/${ids.course}/certificates`);
  const item = teacher.getByTestId("issued-certificate").filter({ hasText: code });
  await item.getByLabel("Reason (private)").fill("Issued in error during testing");
  await item.getByRole("button", { name: "Revoke" }).click();
  await expect(teacher.getByTestId("issued-certificate").filter({ hasText: code })).toContainText("Revoked");

  await anon.goto(`/verify/${code}`);
  await expect(anon.getByTestId("verify-result")).toContainText("has been revoked");
  await expect(anon.getByTestId("verify-result")).not.toContainText("Issued in error"); // reason stays private
  expect((await anon.request.get(`/api/certificates/${code}/pdf`)).status()).toBe(410);

  await page.goto(`/certificates/${ids.course}`);
  await expect(page.getByTestId("certificate-revoked")).toBeVisible();

  // A learner cannot see another course's certificate list.
  await page.goto(`/teach/courses/${ids.course}/certificates`);
  await expect(page.getByRole("heading", { name: "Certificates for this course" })).toHaveCount(0);
  await anon.close();
  await teacher.close();
});
