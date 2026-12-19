import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { can, type Permission, type RoleGrant } from "@/lib/auth/rbac";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import { auth } from "./auth";
import { db } from "./db";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  locale: string;
  /** Last timezone reported by the learner's device (null until first progress). */
  timezone: string | null;
  grants: RoleGrant[];
  /** True until the user has confirmed age and accepted the current terms + privacy policy. */
  needsOnboarding: boolean;
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      locale: true,
      timezone: true,
      adultConfirmedAt: true,
      roles: { select: { role: true, sangatId: true } },
      consents: {
        where: { withdrawnAt: null, version: { in: [TERMS_VERSION, PRIVACY_VERSION] } },
        select: { kind: true, version: true },
      },
    },
  });
  if (!user) return null;

  const accepted = (kind: "TERMS" | "PRIVACY", version: string) =>
    user.consents.some((c) => c.kind === kind && c.version === version);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    locale: user.locale,
    timezone: user.timezone,
    grants: user.roles,
    needsOnboarding:
      !user.adultConfirmedAt ||
      !accepted("TERMS", TERMS_VERSION) ||
      !accepted("PRIVACY", PRIVACY_VERSION),
  };
});

/** Use at the top of every signed-in page and server action. */
export async function requireUser(opts: { allowOnboarding?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (user.needsOnboarding && !opts.allowOnboarding) redirect("/welcome");
  return user;
}

/**
 * Authorization check for pages and actions. Responds 404 rather than 403 so that
 * admin areas are not discoverable.
 */
export async function requirePermission(
  permission: Permission,
  scope?: { sangatId?: string | null },
): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.grants, permission, scope)) notFound();
  return user;
}

/**
 * Opaque per-account key for the device's offline data (saved pages, progress outbox),
 * so a different account on the same browser never sees or sends someone else's.
 * Not the user id itself; it reveals nothing about the account.
 */
export function offlineOwnerKey(userId: string) {
  return createHash("sha256").update(`offline-owner:${userId}`).digest("hex").slice(0, 16);
}
