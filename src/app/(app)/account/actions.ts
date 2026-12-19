"use server";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eraseAccount } from "@/server/account";
import { auth } from "@/server/auth";
import { CATALOG_TAG, courseTag } from "@/server/catalog";
import { requireUser } from "@/server/session";

export type DeleteState = { error?: boolean };

/**
 * GDPR Art. 17 / DPDP s.12: erase the account. Rows that belong to the user cascade; a
 * teacher's courses are transferred or deleted and voice files are removed from storage
 * (see eraseAccount and docs/COMPLIANCE.md).
 */
export async function deleteAccount(_: DeleteState, form: FormData): Promise<DeleteState> {
  const user = await requireUser({ allowOnboarding: true });
  if (form.get("confirm") !== "DELETE") return { error: true };

  const { transferredCourses, deletedCourses } = await eraseAccount(user.id);
  // Published pages are cached: drop deleted courses and the teacher's name on kept ones.
  const changed = [...transferredCourses, ...deletedCourses];
  if (changed.length) {
    updateTag(CATALOG_TAG);
    for (const id of changed) updateTag(courseTag(id));
  }
  // The sessions went with the account; this clears the cookie.
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/");
}
