import "server-only";
import { updateTag } from "next/cache";
import { can } from "@/lib/auth/rbac";
import { CATALOG_TAG, courseTag } from "./catalog";
import { db } from "./db";
import { notifyCourseOwner } from "./notify";
import type { CurrentUser } from "./session";

export class TakeDownError extends Error {}

export const MAX_REASON = 500;
export const MAX_OWNER_MESSAGE = 1000;

/**
 * Platform admins can take a published course down at once (status ARCHIVED): learners can
 * no longer open it, but enrolments, progress and certificates are kept and certificates
 * still verify. The reason is private: it is stored only in the audit log. The owner is
 * emailed that the course was taken down, with the admin's separate message if there is one.
 */
export async function takeDownCourse(actor: CurrentUser, courseId: string, rawReason: string, rawOwnerMessage = "") {
  if (!can(actor.grants, "course.editAny")) throw new TakeDownError("forbidden");
  const reason = rawReason.trim();
  if (!reason || reason.length > MAX_REASON) throw new TakeDownError("bad-reason");
  const ownerMessage = rawOwnerMessage.trim();
  if (ownerMessage.length > MAX_OWNER_MESSAGE) throw new TakeDownError("bad-message");
  const { count } = await db.$transaction(async (tx) => {
    const res = await tx.course.updateMany({ where: { id: courseId, status: "PUBLISHED" }, data: { status: "ARCHIVED" } });
    if (res.count) await tx.auditLog.create({ data: { actorId: actor.id, action: "course.takeDown", entity: "course", entityId: courseId, meta: ownerMessage ? { reason, ownerMessage } : { reason } } });
    return res;
  });
  if (!count) throw new TakeDownError("locked");
  updateTag(CATALOG_TAG);
  updateTag(courseTag(courseId));
  notifyCourseOwner("takenDown", courseId, actor.id, ownerMessage);
}

/**
 * Put a taken-down course back. Archived courses can't be edited, so the content is the
 * same as when it was last approved and no new review is needed. The owner is emailed.
 */
export async function restoreCourse(actor: CurrentUser, courseId: string) {
  if (!can(actor.grants, "course.editAny")) throw new TakeDownError("forbidden");
  const { count } = await db.$transaction(async (tx) => {
    const res = await tx.course.updateMany({ where: { id: courseId, status: "ARCHIVED", publishedAt: { not: null } }, data: { status: "PUBLISHED" } });
    if (res.count) await tx.auditLog.create({ data: { actorId: actor.id, action: "course.restore", entity: "course", entityId: courseId } });
    return res;
  });
  if (!count) throw new TakeDownError("locked");
  updateTag(CATALOG_TAG);
  updateTag(courseTag(courseId));
  notifyCourseOwner("restored", courseId, actor.id);
}

export type CourseFilter = "live" | "down" | "all";

export async function coursesForAdmin(filter: CourseFilter) {
  const status = filter === "live" ? { status: "PUBLISHED" as const } : filter === "down" ? { status: "ARCHIVED" as const } : {};
  const courses = await db.course.findMany({
    where: { isTemplate: false, ...status },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: {
      id: true, slug: true, title: true, status: true, publishedAt: true,
      owner: { select: { name: true, email: true } },
      _count: { select: { enrollments: true, certificates: true } },
    },
  });
  const downs = await db.auditLog.findMany({
    where: { action: "course.takeDown", entityId: { in: courses.filter((c) => c.status === "ARCHIVED").map((c) => c.id) } },
    orderBy: { createdAt: "desc" },
    select: { entityId: true, createdAt: true, meta: true },
  });
  const lastDown = new Map<string, { at: Date; reason: string }>();
  for (const d of downs) {
    if (!lastDown.has(d.entityId)) lastDown.set(d.entityId, { at: d.createdAt, reason: String((d.meta as { reason?: unknown } | null)?.reason ?? "") });
  }
  return courses.map((c) => ({ ...c, takenDown: lastDown.get(c.id) ?? null }));
}
