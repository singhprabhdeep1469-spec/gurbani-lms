import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends transactional email.
 * - With RESEND_API_KEY set: sends via Resend's HTTP API (any provider can be swapped in here).
 * - Without it, outside production: prints the mail and writes it to .dev-mail/<to>.txt
 *   so you (and the Playwright tests) can open magic links locally.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "no-reply@example.org",
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
      }),
    });
    if (!res.ok) throw new Error(`Email send failed: ${res.status}`);
    return;
  }
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_DEV_MAIL) {
    throw new Error("No email provider configured (set RESEND_API_KEY)");
  }
  const dir = path.join(process.cwd(), ".dev-mail");
  await mkdir(dir, { recursive: true });
  const safe = mail.to.replace(/[^a-z0-9@._-]/gi, "_");
  await writeFile(path.join(dir, `${safe}.txt`), `${mail.subject}\n\n${mail.text}\n`);
  console.info(`[dev-mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
}
