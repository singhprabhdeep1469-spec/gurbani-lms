"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";

export type DeleteState = { error?: boolean };

/**
 * GDPR Art. 17 / DPDP s.12: erase the account. Rows that belong to the user cascade.
 * TODO(media increment): also delete the user's recordings from object storage.
 */
export async function deleteAccount(_: DeleteState, form: FormData): Promise<DeleteState> {
  const user = await requireUser({ allowOnboarding: true });
  if (form.get("confirm") !== "DELETE") return { error: true };

  await db.auditLog.create({
    data: { actorId: null, action: "account.delete", entity: "user", entityId: user.id },
  });
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  await db.user.delete({ where: { id: user.id } });
  redirect("/");
}
