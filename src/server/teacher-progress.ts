import "server-only";
import { can } from "@/lib/auth/rbac";
import { summariseCourseProgress } from "@/lib/teacher-progress";
import { db } from "./db";
import type { CurrentUser } from "./session";

/**
 * Progress in one course, for its owner or a platform admin. Null if they may not see it.
 * Reads only this course's lesson ticks, quiz attempts and certificates.
 */
export async function courseProgressForTeacher(user: CurrentUser, courseId: string) {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true, title: true, ownerId: true, isTemplate: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true, title: true,
              blocks: { where: { type: "QUIZ", questions: { some: {} } }, orderBy: { position: "asc" }, select: { id: true, data: true } },
            },
          },
        },
      },
    },
  });
  if (!course || course.isTemplate) return null;
  if (course.ownerId !== user.id && !can(user.grants, "course.editAny")) return null;

  const lessons = course.modules.flatMap((m) => m.lessons);
  const quizzes = lessons.flatMap((l) => l.blocks.map((b) => ({ blockId: b.id, lessonId: l.id, data: b.data })));
  const lessonIds = lessons.map((l) => l.id);

  const enrollments = await db.enrollment.findMany({
    where: { courseId },
    select: { enrolledAt: true, user: { select: { id: true, name: true, email: true } } },
  });
  const userIds = enrollments.map((e) => e.user.id);
  const [progress, bests, certs] = await Promise.all([
    db.lessonProgress.findMany({
      where: { userId: { in: userIds }, lessonId: { in: lessonIds }, completedAt: { not: null } },
      select: { userId: true, lessonId: true, completedAt: true },
    }),
    db.quizAttempt.groupBy({
      by: ["userId", "blockId"],
      where: { userId: { in: userIds }, blockId: { in: quizzes.map((q) => q.blockId) } },
      _max: { score: true },
    }),
    db.certificate.findMany({ where: { courseId, revokedAt: null }, select: { userId: true } }),
  ]);
  const certified = new Set(certs.map((c) => c.userId));

  const summary = summariseCourseProgress(
    lessons,
    quizzes,
    enrollments.map((e) => ({
      ...e.user,
      enrolledAt: e.enrolledAt,
      completed: progress.filter((p) => p.userId === e.user.id).map((p) => ({ lessonId: p.lessonId, at: p.completedAt! })),
      quizBest: new Map(bests.filter((b) => b.userId === e.user.id && b._max.score !== null).map((b) => [b.blockId, b._max.score!])),
      hasCertificate: certified.has(e.user.id),
    })),
  );
  return { course, lessons, quizzes, ...summary };
}
