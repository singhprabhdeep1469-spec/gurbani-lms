import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { db } from "./db";
import { sendMail } from "./mail";
import { chooseLocale } from "@/i18n";
import { magicLinkEmail } from "@/lib/emails";

const MAGIC_LINK_MINUTES = 15;

/** Social providers are switched on only when their credentials are configured. */
function socialProviders() {
  const providers: Record<string, { clientId: string; clientSecret: string }> = {};
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }
  if (process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET) {
    providers.apple = {
      clientId: process.env.APPLE_CLIENT_ID,
      clientSecret: process.env.APPLE_CLIENT_SECRET,
    };
  }
  return providers;
}

export const enabledSocialProviders = Object.keys(socialProviders()) as ("google" | "apple")[];

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  // No passwords: magic link + Google/Apple only.
  emailAndPassword: { enabled: false },
  socialProviders: socialProviders(),
  trustedOrigins: process.env.APPLE_CLIENT_ID ? ["https://appleid.apple.com"] : [],
  // Kept in the database so the limits hold across serverless instances.
  rateLimit: { storage: "database" },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      locale: { type: "string", required: false, defaultValue: "en", input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Everyone starts as a student. Other roles are granted by admins.
        after: async (user) => {
          await db.roleAssignment.create({ data: { userId: user.id, role: "STUDENT" } });
        },
      },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 60 * MAGIC_LINK_MINUTES,
      // Limits are per IP address. A whole class on one Gurdwara Wi-Fi shares an IP,
      // so the library default (5/min) is too strict. Tune with MAGIC_LINK_RATE_LIMIT_PER_MIN.
      rateLimit: { window: 60, max: Number(process.env.MAGIC_LINK_RATE_LIMIT_PER_MIN ?? 30) },
      sendMagicLink: async ({ email, url }, ctx) => {
        // Same order as pages: this device's choice, then the account's, then the browser's.
        const headers = ctx?.request?.headers ?? ctx?.headers;
        const stored = await db.user.findUnique({ where: { email }, select: { locale: true } });
        const locale = chooseLocale({
          cookie: headers?.get("cookie"),
          stored: stored?.locale,
          acceptLanguage: headers?.get("accept-language"),
        });
        await sendMail({ to: email, ...magicLinkEmail(locale, url, MAGIC_LINK_MINUTES) });
      },
    }),
    nextCookies(), // must stay last: lets server actions set the session cookie
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
