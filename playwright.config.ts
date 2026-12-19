import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL,
    trace: "off",
    // Optional: point at a preinstalled Chromium (e.g. in sandboxes) instead of `npx playwright install`.
    launchOptions: {
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
      // A fake microphone (a test tone) so recitation recording can be tested.
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    },
    permissions: ["microphone"],
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Run `npm run build` first. Uses the dev mailer so tests can read magic links.
    command: `npx next start -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    env: { BETTER_AUTH_URL: baseURL, ALLOW_DEV_MAIL: "1", MAGIC_LINK_RATE_LIMIT_PER_MIN: "1000", CRON_SECRET: "e2e-cron-secret" },
  },
});
