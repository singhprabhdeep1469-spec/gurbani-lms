/**
 * Role-based access control. Pure functions only: no database, no framework.
 * Every authorization decision in the app goes through `can()` or `canGrantRole()`,
 * so this file is the single place to read (and test) who may do what.
 */
import type { Role } from "@/generated/prisma/enums";

export type { Role };

export interface RoleGrant {
  role: Role;
  /** Set only for roles scoped to one sangat (e.g. SANGAT_ADMIN). */
  sangatId: string | null;
}

export const ROLES: readonly Role[] = [
  "STUDENT",
  "TEACHER",
  "REVIEWER",
  "PARENT",
  "SANGAT_ADMIN",
  "SUPER_ADMIN",
] as const;

export type Permission =
  | "course.create"
  | "course.editOwn"
  | "course.editAny"
  | "course.review" // approve/reject commentary & lessons (never your own — see canReview)
  | "submission.review"
  | "source.verifyLicense"
  | "user.list"
  | "role.grant"
  | "sangat.manage"
  | "moderation.act";

/** Permissions each role holds. Scoped roles only hold them inside their sangat. */
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  STUDENT: [],
  PARENT: [],
  TEACHER: ["course.create", "course.editOwn", "submission.review"],
  REVIEWER: ["course.review"],
  SANGAT_ADMIN: ["user.list", "role.grant", "sangat.manage", "moderation.act"],
  SUPER_ADMIN: [
    "course.create",
    "course.editOwn",
    "course.editAny",
    "course.review",
    "submission.review",
    "source.verifyLicense",
    "user.list",
    "role.grant",
    "sangat.manage",
    "moderation.act",
  ],
};

/** Roles that only make sense attached to a sangat. */
export const SCOPED_ROLES: readonly Role[] = ["SANGAT_ADMIN"];

export function hasRole(grants: readonly RoleGrant[], role: Role): boolean {
  return grants.some((g) => g.role === role);
}

/**
 * Does the user hold `permission`?
 * - Without `scope`, any grant of the permission counts, except that a scoped role
 *   only counts when `scope.sangatId` matches.
 * - SUPER_ADMIN is global.
 */
export function can(
  grants: readonly RoleGrant[],
  permission: Permission,
  scope?: { sangatId?: string | null },
): boolean {
  return grants.some((g) => {
    if (!ROLE_PERMISSIONS[g.role].includes(permission)) return false;
    if (g.role === "SUPER_ADMIN") return true;
    if (SCOPED_ROLES.includes(g.role)) {
      return scope?.sangatId != null && scope.sangatId === g.sangatId;
    }
    return true;
  });
}

/**
 * Who may grant which role:
 * - SUPER_ADMIN: any role, anywhere.
 * - SANGAT_ADMIN: STUDENT or TEACHER (and PARENT) inside their own sangat only.
 *   They can never create admins or reviewers — that stays with the platform team.
 */
export function canGrantRole(
  granter: readonly RoleGrant[],
  role: Role,
  sangatId: string | null,
): boolean {
  if (hasRole(granter, "SUPER_ADMIN")) {
    if (SCOPED_ROLES.includes(role)) return sangatId != null;
    return true;
  }
  const sangatGrantable: Role[] = ["STUDENT", "TEACHER", "PARENT"];
  return (
    sangatGrantable.includes(role) &&
    sangatId != null &&
    granter.some((g) => g.role === "SANGAT_ADMIN" && g.sangatId === sangatId)
  );
}

/**
 * Two-person rule for religious content: a reviewer can approve a course only if
 * they hold course.review AND neither own it nor submitted the changes under review.
 * (An author whose account was deleted leaves the owner empty; whoever then revised and
 * submitted the course still may not approve it.)
 */
export function canReview(
  grants: readonly RoleGrant[],
  reviewerId: string,
  authorId: string | null,
  submitterId: string | null = null,
): boolean {
  return can(grants, "course.review") && reviewerId !== authorId && reviewerId !== submitterId;
}
