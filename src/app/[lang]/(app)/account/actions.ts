"use server";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { deleteUserAccount } from "@/server/account";
import { auth } from "@/server/auth";
import { CATALOG_TAG, courseTag } from "@/server/catalog";
import { requireUser } from "@/server/session";

export type DeleteState = { error?: boolean };

/** Erase the account (see `deleteUserAccount`), then end the session. */
export async function deleteAccount(_: DeleteState, form: FormData): Promise<DeleteState> {
  const user = await requireUser({ allowOnboarding: true });
  if (form.get("confirm") !== "DELETE") return { error: true };
  // Delete first: if anything fails, the person is still signed in and can try again.
  const { kept } = await deleteUserAccount(user.id);
  // Published lessons are cached: drop the removed reciter name from kept courses.
  if (kept.length) {
    updateTag(CATALOG_TAG);
    for (const id of kept) updateTag(courseTag(id));
  }
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/");
}
