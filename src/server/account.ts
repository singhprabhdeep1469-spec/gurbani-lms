import "server-only";
import { FORMER_TEACHER_RECITER, FORMER_TEACHER_USER, keepsCourseOnErasure } from "@/lib/account-erasure";
import { deleteAudioAssets } from "./audio";
import { db } from "./db";

/**
 * GDPR Art. 17 / DPDP s.12: erase an account. Decision record: docs/COMPLIANCE.md.
 *
 * Rows that belong only to the user cascade. Courses need a decision, because learners
 * depend on them (the Course → owner relation is Restrict on purpose, so a course is never
 * deleted by accident):
 * - courses learners use (see keepsCourseOnErasure) move to the "former teacher" platform
 *   account, with their review history; the teacher's name is replaced on the reference
 *   recordings they uploaded, which keep playing;
 * - all other courses (drafts, courses in review) are deleted;
 * - voice files that are no longer used (learner recordings, references of deleted drafts)
 *   are made unplayable inside the transaction and then deleted from storage.
 *
 * The caller must invalidate the catalog cache for the returned courses.
 *
 * Everything in the database, including the audit entry, happens in one transaction, so a
 * failure leaves the account as it was rather than half-erased.
 */
export async function eraseAccount(userId: string) {
  const [owned, uploads] = await Promise.all([
    db.course.findMany({
      where: { ownerId: userId },
      select: { id: true, status: true, _count: { select: { enrollments: true, certificates: true } } },
    }),
    db.audioAsset.findMany({ where: { uploadedById: userId }, select: { id: true, kind: true } }),
  ]);
  const keep = owned.filter((c) => keepsCourseOnErasure({ status: c.status, ...c._count })).map((c) => c.id);
  const remove = owned.map((c) => c.id).filter((id) => !keep.includes(id));
  const references = uploads.filter((a) => a.kind === "LESSON").map((a) => a.id);

  const toDelete = await db.$transaction(async (tx) => {
    await tx.course.deleteMany({ where: { id: { in: remove } } });
    if (keep.length) {
      await tx.user.upsert({ where: { id: FORMER_TEACHER_USER.id }, update: {}, create: { ...FORMER_TEACHER_USER } });
      await tx.course.updateMany({ where: { id: { in: keep } }, data: { ownerId: FORMER_TEACHER_USER.id } });
    }
    // Review requests on deleted courses went with them; the rest belong to kept courses.
    await tx.reviewRequest.updateMany({ where: { submittedById: userId }, data: { submittedById: FORMER_TEACHER_USER.id } });

    // Reference recordings still used by any course keep playing, without the teacher's name.
    const used = references.length === 0 ? [] : (await tx.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT data->>'referenceAudioId' AS id FROM "LessonBlock"
      WHERE type = 'RECITATION' AND data->>'referenceAudioId' = ANY(${references})`).map((r) => r.id);
    if (used.length) {
      await tx.audioAsset.updateMany({ where: { id: { in: used } }, data: { reciter: FORMER_TEACHER_RECITER } });
      await tx.$executeRaw`
        UPDATE "LessonBlock" SET data = jsonb_set(data, '{reciter}', to_jsonb(${FORMER_TEACHER_RECITER}::text))
        WHERE type = 'RECITATION' AND data->>'referenceAudioId' = ANY(${used})`;
    }
    // Everything else the user uploaded goes. Expire it now so it is unplayable even if
    // deleting the files below fails (the daily retention job then retries).
    const unused = uploads.map((a) => a.id).filter((id) => !used.includes(id));
    await tx.audioAsset.updateMany({ where: { id: { in: unused } }, data: { expiresAt: new Date() } });

    await tx.auditLog.create({
      data: {
        actorId: null, action: "account.delete", entity: "user", entityId: userId,
        meta: { transferredCourses: keep, deletedCourses: remove, keptRecordings: used, deletedRecordings: unused.length },
      },
    });
    await tx.user.delete({ where: { id: userId } });
    return unused;
  }, { timeout: 30_000 });

  try {
    await deleteAudioAssets(toDelete);
  } catch (e) {
    // The account is gone and the files are already unplayable; the retention job deletes them.
    console.error("account erasure: deleting audio files failed, left for the retention job", e);
  }
  return { transferredCourses: keep, deletedCourses: remove };
}
