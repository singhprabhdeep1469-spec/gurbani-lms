import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { db } from "./db";
import { sendMail } from "./mail";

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
      expiresIn: 60 * 15,
      // Limits are per IP address. A whole class on one Gurdwara Wi-Fi shares an IP,
      // so the library default (5/min) is too strict. Tune with MAGIC_LINK_RATE_LIMIT_PER_MIN.
      rateLimit: { window: 60, max: Number(process.env.MAGIC_LINK_RATE_LIMIT_PER_MIN ?? 30) },
      sendMagicLink: async ({ email, url }) => {
        await sendMail({
          to: email,
          subject: "Your sign-in link",
          text: `Use this link to sign in. It works once and expires in 15 minutes.\n\n${url}\n\nIf you did not ask for this, you can ignore this email.`,
        });
      },
    }),
    nextCookies(), // must stay last: lets server actions set the session cookie
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
