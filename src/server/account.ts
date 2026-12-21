import "server-only";
import { deleteUnusedReferences, deleteUserRecordings } from "./audio";
import { db } from "./db";

/**
 * What deleting an account does to the courses it owns.
 *
 * - Never-published courses (drafts, or in review but never live) are the author's private
 *   work with no learners: they are deleted with the account.
 * - Courses that were ever published, and curriculum templates, have learners (enrolments,
 *   progress, certificates that link to them). They stay, with the owner cleared, so the
 *   author's name and account are gone; admins with `course.editAny` look after them.
 * - So does any course with an enrolment or a certificate, even if it is not published now:
 *   revising a published course clears `publishedAt`, and deleting it would take its
 *   learners' progress and certificates with it.
 */
export async function courseDeletionPlan(userId: string) {
  const owned = await db.course.findMany({
    where: { ownerId: userId },
    select: {
      id: true, title: true, publishedAt: true, isTemplate: true,
      _count: { select: { enrollments: true, certificates: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const keep = owned.filter((c) => c.publishedAt !== null || c.isTemplate || c._count.enrollments > 0 || c._count.certificates > 0);
  const remove = owned.filter((c) => !keep.includes(c));
  return { keep, remove };
}

/** GDPR Art. 17 / DPDP s.12 erasure. Storage files first: rows alone would leave them behind. */
export async function deleteUserAccount(userId: string) {
  const { keep, remove } = await courseDeletionPlan(userId);
  await deleteUserRecordings(userId);
  await db.$transaction([
    db.course.deleteMany({ where: { id: { in: remove.map((c) => c.id) }, ownerId: userId } }),
    ...keep.map((c) =>
      db.auditLog.create({ data: { actorId: null, action: "course.ownerDeleted", entity: "course", entityId: c.id } }),
    ),
  ]);
  // After the courses go, their reference recordings may be unused.
  await deleteUnusedReferences(userId);
  // The ones still used keep playing in the kept courses, without the person's name
  // ("Recorded by …"), which is stored on the recording and copied into the lesson.
  const kept = (await db.audioAsset.findMany({ where: { uploadedById: userId, kind: "LESSON" }, select: { id: true } })).map((a) => a.id);
  await db.$transaction([
    db.audioAsset.updateMany({ where: { id: { in: kept } }, data: { reciter: null } }),
    db.$executeRaw`UPDATE "LessonBlock" SET data = data - 'reciter'
      WHERE type = 'RECITATION' AND data->>'referenceAudioId' = ANY(${kept})`,
    db.auditLog.create({
      data: { actorId: null, action: "account.delete", entity: "user", entityId: userId, meta: { coursesDeleted: remove.length, coursesKept: keep.length } },
    }),
    // Cascades to the person's own rows; clears ownership of kept courses and review requests.
    db.user.delete({ where: { id: userId } }),
  ]);
  return { kept: keep.map((c) => c.id) };
}
