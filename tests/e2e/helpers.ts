import { execFileSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const mailFile = (email: string) => path.join(process.cwd(), ".dev-mail", `${email}.txt`);

/** Requests a magic link through the UI, reads it from the dev mailbox and opens it. */
export async function signInWithMagicLink(page: Page, email: string, next = "/dashboard") {
  await rm(mailFile(email), { force: true });
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page).toHaveURL(/\/sign-in\/check-email/);
  const mail = await readFile(mailFile(email), "utf8");
  const link = mail.match(/https?:\/\/\S+/)?.[0];
  expect(link, "magic link in email").toBeTruthy();
  await page.goto(link!);
}

export function grantRoleCli(email: string, role: string) {
  execFileSync("npx", ["tsx", "scripts/grant-role.ts", email, role], { stdio: "pipe" });
}

/** New account through the real flow: magic link → age & consent step → dashboard. */
export async function signUpAndOnboard(page: Page, email: string) {
  await signInWithMagicLink(page, email);
  await expect(page).toHaveURL(/\/welcome/);
  await page.getByLabel("I am 18 years old or older.").check();
  await page.getByLabel(/I agree to the Terms of Use/).check();
  await page.getByLabel(/I have read the Privacy Policy/).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}
