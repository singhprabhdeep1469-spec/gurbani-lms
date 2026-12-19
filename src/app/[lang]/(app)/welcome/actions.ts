"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";

const schema = z.object({
  adult: z.literal("on"),
  terms: z.literal("on"),
  privacy: z.literal("on"),
});

export type WelcomeState = { error?: boolean };

export async function acceptWelcome(_: WelcomeState, form: FormData): Promise<WelcomeState> {
  const user = await requireUser({ allowOnboarding: true });
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: true };

  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { adultConfirmedAt: new Date() } }),
    db.consentRecord.createMany({
      data: [
        { userId: user.id, kind: "TERMS", version: TERMS_VERSION },
        { userId: user.id, kind: "PRIVACY", version: PRIVACY_VERSION },
      ],
    }),
  ]);
  redirect("/dashboard");
}
