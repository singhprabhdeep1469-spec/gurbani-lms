import { expect, test } from "@playwright/test";
import { addShabadBlock, addVideoBlock, cleanup, userLocale, insertPublishedCourse, insertSourcedLine, removeSourcedLine } from "./fixtures";
import { readFile, rm } from "node:fs/promises";
import { mailFile, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-io-${run}`;
let saveable: Awaited<ReturnType<typeof insertPublishedCourse>>;
let restricted: Awaited<ReturnType<typeof insertPublishedCourse>>;
let restrictedSource: string;

test.beforeAll(async () => {
  saveable = await insertPublishedCourse(`${run}a`, `${prefix}-owner-a@example.test`);
  restricted = await insertPublishedCourse(`${run}b`, `${prefix}-owner-b@example.test`);
  const line = await insertSourcedLine(`io${run}`, false);
  restrictedSource = line.attribution;
  await addShabadBlock(restricted.lesson1, line.lineId);
  await addVideoBlock(restricted.lesson2);
});
test.afterAll(async () => {
  await cleanup("e2e-io-");
  await removeSourcedLine(`io${run}`);
});

test.describe("Punjabi interface", () => {
  test("follows the browser language, and can be switched without changing the URL", async ({ browser }) => {
    const pa = await browser.newContext({ locale: "pa-IN" });
    const page = await pa.newPage();
    await page.goto("/courses");
    await expect(page.locator("html")).toHaveAttribute("lang", "pa");
    await expect(page.getByRole("heading", { level: 1, name: "ਕੋਰਸ" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ਸਾਈਨ ਇਨ" })).toBeVisible();

    // Switch to English: same address, English text, choice remembered.
    await page.getByTestId("language-switcher").getByRole("button", { name: "English" }).click();
    await expect(page).toHaveURL(/\/courses$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await pa.close();
  });

  test("a /pa/ link sets Punjabi and lands on the normal address", async ({ page }) => {
    await page.goto("/courses");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.goto("/pa/courses");
    await expect(page).toHaveURL(/\/courses$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "pa");
    await expect(page.getByTestId("language-switcher").getByRole("button", { name: "ਪੰਜਾਬੀ" })).toHaveAttribute("aria-current", "true");
    // Course content without a Punjabi version falls back to English, labelled as such by the page.
    await page.goto(`/courses/${saveable.slug}/${saveable.lesson1}`);
    await expect(page.getByText("Teaching text 1")).toBeVisible();
    await expect(page.getByRole("link", { name: "ਆਪਣੀ ਤਰੱਕੀ ਸੰਭਾਲਣ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ" })).toBeVisible();
  });
});

test("sign-in emails come in the person's language", async ({ browser }) => {
  const email = `${prefix}-pa@example.test`;
  const readMail = async () => {
    const mail = await readFile(mailFile(email), "utf8");
    return { subject: mail.split("\n")[0], link: mail.match(/https?:\/\/\S+/)![0], text: mail };
  };

  // Sign up from a Punjabi browser, through the Punjabi pages.
  const pa = await browser.newContext({ locale: "pa-IN" });
  const page = await pa.newPage();
  await rm(mailFile(email), { force: true });
  await page.goto("/sign-in");
  await page.getByLabel("ਈਮੇਲ ਪਤਾ").fill(email);
  await page.getByRole("button", { name: "ਮੈਨੂੰ ਸਾਈਨ-ਇਨ ਲਿੰਕ ਭੇਜੋ" }).click();
  await expect(page).toHaveURL(/\/sign-in\/check-email/);
  let mail = await readMail();
  expect(mail.subject).toBe("ਤੁਹਾਡਾ ਸਾਈਨ-ਇਨ ਲਿੰਕ");
  expect(mail.text).toContain("Your sign-in link"); // English copy underneath
  await page.goto(mail.link);
  await expect(page).toHaveURL(/\/welcome/);
  for (const name of ["adult", "terms", "privacy"]) await page.locator(`input[name="${name}"]`).check();
  await page.getByRole("button", { name: "ਜਾਰੀ ਰੱਖੋ" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect(await userLocale(email)).toBe("pa");
  await pa.close();

  // Later, from a new device with an English browser and no language chosen: the account's language wins.
  const en = await browser.newContext({ locale: "en-GB" });
  const page2 = await en.newPage();
  await rm(mailFile(email), { force: true });
  await page2.goto("/sign-in");
  await page2.getByLabel("Email address").fill(email);
  await page2.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page2).toHaveURL(/\/sign-in\/check-email/);
  mail = await readMail();
  expect(mail.subject).toBe("ਤੁਹਾਡਾ ਸਾਈਨ-ਇਨ ਲਿੰਕ");

  // Choosing English on this device then wins for this device.
  await page2.getByTestId("language-switcher").getByRole("button", { name: "English" }).click();
  await expect.poll(async () => (await en.cookies()).find((c) => c.name === "lang")?.value).toBe("en");
  await rm(mailFile(email), { force: true });
  await page2.goto("/sign-in");
  await page2.getByLabel("Email address").fill(email);
  await page2.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page2).toHaveURL(/\/sign-in\/check-email/);
  mail = await readMail();
  expect(mail.subject).toBe("Your sign-in link");
  expect(mail.text).not.toMatch(/[\u0A00-\u0A7F]/);
  await en.close();
});

test("save a course, study and complete a lesson offline, then sync", async ({ page, context }) => {
  await signUpAndOnboard(page, `${prefix}-learner@example.test`);

  // A course showing a source whose licence forbids offline storage can't be saved.
  const blocked = await page.request.get(`/api/offline/courses/${restricted.slug}`);
  expect(await blocked.json()).toEqual({ ok: false, reason: "licence", sources: [restrictedSource] });
  await page.goto(`/courses/${restricted.slug}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole("button", { name: "Save for offline" }).click();
  await expect(page.getByTestId("save-offline").getByRole("alert")).toContainText(restrictedSource);
  await expect(page.getByRole("button", { name: "Save for offline" })).toHaveCount(0);

  // Save the other course.
  await page.goto(`/courses/${saveable.slug}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole("button", { name: "Save for offline" }).click();
  await expect(page.getByTestId("offline-saved")).toContainText("Available offline until");
  // Reloading shows it as saved.
  await page.reload();
  await expect(page.getByRole("button", { name: "Update saved copy" })).toBeVisible();

  // Offline: saved lessons open; progress is queued on the device.
  await context.setOffline(true);
  await page.goto(`/courses/${saveable.slug}/${saveable.lesson1}`);
  await expect(page.getByText("Teaching text 1")).toBeVisible();
  await page.getByRole("button", { name: "Mark lesson as complete" }).click();
  await expect(page.getByTestId("progress-queued")).toContainText("It will be sent when you're back online");
  // Re-opening the saved page still shows it waiting.
  await page.reload();
  await expect(page.getByTestId("progress-queued")).toBeVisible();

  // A page that wasn't saved shows the offline page, listing saved courses.
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await expect(page.getByTestId("offline-saved-list").getByRole("link", { name: `Progress course ${run}a` })).toBeVisible();

  // Back online: the queued completion is sent and the server shows it.
  await context.setOffline(false);
  await page.goto(`/courses/${saveable.slug}/${saveable.lesson1}`);
  // Each load sends anything still queued; the server's own copy then shows the lesson complete.
  await expect(async () => {
    await page.reload();
    await expect(page.getByTestId("lesson-complete").filter({ visible: true })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByTestId("progress-queued")).toHaveCount(0);
  await page.goto(`/courses/${saveable.slug}`);
  await expect(page.getByTestId("course-progress")).toContainText("1 of 2 lessons complete");

  // Signing out removes saved pages from the device.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  const left = await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("gl-course:")));
  expect(left).toEqual([]);
});

test("videos from other sites load only when asked", async ({ page }) => {
  const thirdParty: string[] = [];
  page.on("request", (r) => {
    const host = new URL(r.url()).hostname;
    if (host !== "localhost") thirdParty.push(host);
  });
  await page.route(/youtube/, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>stub player</p>" }));
  await page.goto(`/courses/${restricted.slug}/${restricted.lesson2}`);
  await expect(page.getByText("The video loads from www.youtube-nocookie.com")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(thirdParty).toEqual([]);
  await expect(page.locator("iframe")).toHaveCount(0);

  await page.getByRole("button", { name: "Load video" }).click();
  await expect(page.locator('iframe[title="Test video"]')).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/e2eTestVid0?autoplay=1");
});
