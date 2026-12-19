import "server-only";
import { can } from "@/lib/auth/rbac";
import { db } from "./db";
import { enroll, ProgressError, touchActivity } from "./progress";
import type { CurrentUser } from "./session";

export const MAX_REFLECTION_CHARS = 5000;

export async function submitReflection(userId: string, blockId: string, text: string, timeZone?: string) {
  const body = text.trim();
  if (!body || body.length > MAX_REFLECTION_CHARS) throw new ProgressError("Reflection must be 1–5000 characters");
  const block = await db.lessonBlock.findUnique({
    where: { id: blockId },
    select: { type: true, lesson: { select: { module: { select: { course: { select: { id: true, status: true } } } } } } },
  });
  if (!block || block.type !== "ASSIGNMENT" || block.lesson.module.course.status !== "PUBLISHED") {
    throw new ProgressError("Assignment not available");
  }
  await db.submission.create({ data: { userId, blockId, kind: "REFLECTION", text: body } });
  await enroll(userId, block.lesson.module.course.id);
  await touchActivity(userId, timeZone);
}

export function latestSubmission(userId: string, blockId: string) {
  return db.submission.findFirst({
    where: { userId, blockId },
    orderBy: { createdAt: "desc" },
    select: { text: true, status: true, feedback: true, createdAt: true, reviewedAt: true },
  });
}

/** Submissions a teacher may see: those in courses they own (platform admins see all). */
function visibleTo(user: CurrentUser) {
  return can(user.grants, "course.editAny") ? {} : { block: { lesson: { module: { course: { ownerId: user.id } } } } };
}

export function submissionQueue(user: CurrentUser) {
  return db.submission.findMany({
    // Expired recordings drop out of the queue (the file is deleted by the retention job).
    where: {
      status: "SUBMITTED", ...visibleTo(user),
      OR: [{ kind: "REFLECTION" }, { kind: "RECITATION", audio: { expiresAt: { gt: new Date() } } }],
    },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true, kind: true, text: true, createdAt: true, audioId: true,
      user: { select: { name: true } }, // first name only shown; no email to limit exposure
      block: { select: { data: true, lesson: { select: { title: true, module: { select: { course: { select: { title: true } } } } } } } },
    },
  });
}

export async function giveFeedback(user: CurrentUser, submissionId: string, feedback: string) {
  const text = feedback.trim();
  if (!text || text.length > MAX_REFLECTION_CHARS) throw new ProgressError("Feedback must be 1–5000 characters");
  const sub = await db.submission.findFirst({ where: { id: submissionId, ...visibleTo(user) }, select: { id: true } });
  if (!sub) throw new ProgressError("Not found");
  await db.submission.update({
    where: { id: sub.id },
    data: { feedback: text, status: "REVIEWED", reviewedById: user.id, reviewedAt: new Date() },
  });
}
