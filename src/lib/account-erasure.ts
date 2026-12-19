import type { ContentStatus } from "@/generated/prisma/enums";

/**
 * Account erasure for teachers (GDPR Art. 17 / DPDP s.12). See docs/COMPLIANCE.md.
 *
 * Courses that learners use are handed to a platform account, so learners keep their
 * progress and certificates. All other courses are deleted with the account.
 */

/** Owns courses whose teacher deleted their account. A reserved .invalid address: it can never sign in. */
export const FORMER_TEACHER_USER = {
  id: "system-former-teacher",
  email: "former-teacher@system.invalid",
  name: "Former teacher",
} as const;

/** Replaces the deleted teacher's name as the speaker of their reference recordings ("Recorded by …"). */
export const FORMER_TEACHER_RECITER = "a former teacher";

export interface OwnedCourse {
  status: ContentStatus;
  enrollments: number;
  certificates: number;
}

/**
 * Keep the course (transfer it) if learners see it or depend on it: published or archived,
 * or anyone is enrolled or holds a certificate (e.g. a published course under revision).
 * Deleting such a course would cascade to learners' progress and certificates.
 */
export function keepsCourseOnErasure(c: OwnedCourse): boolean {
  return c.status === "PUBLISHED" || c.status === "ARCHIVED" || c.enrollments > 0 || c.certificates > 0;
}
