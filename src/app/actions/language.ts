"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocale, LOCALE_COOKIE } from "@/i18n";
import { safeNextPath } from "@/lib/safe-redirect";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/session";

/** Saves the interface language (cookie for everyone, and the account for signed-in users). */
export async function setLanguage(form: FormData) {
  const locale = form.get("locale");
  const back = safeNextPath(String(form.get("returnTo") ?? ""), "/");
  if (!isLocale(locale)) redirect(back);
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const user = await getCurrentUser();
  if (user && user.locale !== locale) await db.user.update({ where: { id: user.id }, data: { locale } });
  redirect(back);
}
