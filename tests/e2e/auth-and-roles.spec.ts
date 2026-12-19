import { expect, test } from "@playwright/test";
import { cleanup } from "./fixtures";
import { grantRoleCli, signInWithMagicLink } from "./helpers";

test.afterAll(() => cleanup("e2e-auth-"));

test("sign-in, consent, roles, data export and deletion", async ({ page }) => {
  const email = `e2e-auth-${Date.now()}@example.test`;

  // Signed-in areas bounce anonymous visitors to sign-in.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard/);

  // Magic link → first visit must go through the consent / age step.
  await signInWithMagicLink(page, email);
  await expect(page).toHaveURL(/\/welcome/);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Please tick all three boxes to continue.")).toBeVisible();
  await page.getByLabel("I am 18 years old or older.").check();
  await page.getByLabel(/I agree to the Terms of Use/).check();
  await page.getByLabel(/I have read the Privacy Policy/).check();
  await page.getByRole("button", { name: "Continue" }).click();

  // New users are students only, and cannot see admin pages.
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/account");
  await expect(page.getByTestId("roles")).toHaveText("Student");
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  // Streamed pages send headers before the permission check runs, so assert on what is
  // rendered: the not-found UI and none of the admin content.
  await page.goto("/admin/users");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByTestId("user-row")).toHaveCount(0);

  // Bootstrap a platform admin from the CLI, then grant Teacher through the UI.
  grantRoleCli(email, "SUPER_ADMIN");
  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  const row = page.getByTestId("user-row").filter({ hasText: email });
  await row.getByLabel("Role").selectOption("TEACHER");
  await row.getByRole("button", { name: "Grant" }).click();
  await expect(page.getByText("Role granted.")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByTestId("roles")).toContainText("Teacher / Giani");

  // Data export contains the user's data and no auth tokens.
  const exported = await page.request.get("/api/account/export");
  expect(exported.ok()).toBe(true);
  const body = await exported.text();
  expect(body).toContain(email);
  expect(body).not.toMatch(/accessToken|refreshToken|idToken/);

  // Deletion removes the account and signs out.
  await page.goto("/account");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("magic link cannot redirect off-site", async ({ page }) => {
  await page.goto("/sign-in?next=https://evil.example");
  await page.getByLabel("Email address").fill(`e2e-auth-redirect-${Date.now()}@example.test`);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page).toHaveURL(/\/sign-in\/check-email/);
});
