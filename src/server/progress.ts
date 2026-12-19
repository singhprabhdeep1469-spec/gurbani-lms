import "server-only";
import { isValidTimeZone, localDay } from "@/lib/progress";
import { isValidAng, TOTAL_ANGS } from "@/lib/sehaj-paath";
import { db } from "./db";

/**
 * Learner progress. Every write here is idempotent so the offline outbox (PWA) can
 * replay operations safely: completing a lesson twice or reading an Ang twice is a no-op.
 */

export class ProgressError extends Error {}

const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** Resolve the learner's timezone (device-reported if valid, else last known, else UTC). */
async function resolveTimeZone(userId: string, reported: string | null | undefined): Promise<string> {
  if (reported && isValidTimeZone(reported)) {
    await db.user.update({ where: { id: userId }, data: { timezone: reported } });
    return reported;
  }
  const u = await db.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  return u?.timezone ?? "UTC";
}

/** Counts today as a study day (quizzes, practice and reflections call this too). */
export async function touchActivity(userId: string, timeZone?: string | null) {
  await recordActivity(userId, new Date(), await resolveTimeZone(userId, timeZone));
}

async function recordActivity(userId: string, at: Date, timeZone: string) {
  const day = dayToDate(localDay(at, timeZone));
  await db.activityDay.upsert({
    where: { userId_day: { userId, day } },
    update: {},
    create: { userId, day },
  });
}

async function publishedLesson(lessonId: string) {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, module: { select: { course: { select: { id: true, status: true } } } } },
  });
  if (!lesson || lesson.module.course.status !== "PUBLISHED") throw new ProgressError("Lesson not available");
  return { lessonId: lesson.id, courseId: lesson.module.course.id };
}

export async function enroll(userId: string, courseId: string) {
  const course = await db.course.findUnique({ where: { id: courseId }, select: { status: true } });
  if (course?.status !== "PUBLISHED") throw new ProgressError("Course not available");
  await db.enrollment.upsert({
    where: { userId_courseId: { userId, courseId } },
    update: {},
    create: { userId, courseId },
  });
}

/** Marks course completion when every lesson is complete (and clears it otherwise). */
async function syncCourseCompletion(userId: string, courseId: string) {
  const [total, done] = await Promise.all([
    db.lesson.count({ where: { module: { courseId } } }),
    db.lessonProgress.count({ where: { userId, completedAt: { not: null }, lesson: { module: { courseId } } } }),
  ]);
  const complete = total > 0 && done >= total;
  await db.enrollment.updateMany({
    where: { userId, courseId, completedAt: complete ? null : { not: null } },
    data: { completedAt: complete ? new Date() : null },
  });
  return complete;
}

export async function completeLesson(
  userId: string,
  lessonId: string,
  opts: { timeZone?: string | null; at?: Date; clientOpId?: string } = {},
) {
  const { courseId } = await publishedLesson(lessonId);
  const at = opts.at ?? new Date();
  const tz = await resolveTimeZone(userId, opts.timeZone);
  await enroll(userId, courseId);
  await db.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    update: { completedAt: at, clientOpId: opts.clientOpId },
    create: { userId, lessonId, completedAt: at, clientOpId: opts.clientOpId },
  });
  await recordActivity(userId, at, tz);
  return { courseId, courseComplete: await syncCourseCompletion(userId, courseId) };
}

export async function uncompleteLesson(userId: string, lessonId: string) {
  const { courseId } = await publishedLesson(lessonId);
  await db.lessonProgress.updateMany({ where: { userId, lessonId }, data: { completedAt: null } });
  await syncCourseCompletion(userId, courseId);
  return { courseId };
}

export async function completedLessonIds(userId: string, courseId: string): Promise<Set<string>> {
  const rows = await db.lessonProgress.findMany({
    where: { userId, completedAt: { not: null }, lesson: { module: { courseId } } },
    select: { lessonId: true },
  });
  return new Set(rows.map((r) => r.lessonId));
}

export async function isEnrolled(userId: string, courseId: string) {
  return !!(await db.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } }, select: { id: true } }));
}

export async function activityDays(userId: string): Promise<string[]> {
  const since = new Date(Date.now() - 400 * 86_400_000);
  const rows = await db.activityDay.findMany({ where: { userId, day: { gte: since } }, select: { day: true } });
  return rows.map((r) => r.day.toISOString().slice(0, 10));
}

/** Enrolled courses with ordered lesson ids and completed ids, for the dashboard. */
export async function enrolledCourses(userId: string) {
  const enrollments = await db.enrollment.findMany({
    where: { userId, course: { status: "PUBLISHED" } },
    orderBy: { enrolledAt: "desc" },
    select: {
      completedAt: true,
      course: {
        select: {
          id: true, slug: true, title: true,
          modules: { orderBy: { position: "asc" }, select: { lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } } } },
        },
      },
    },
  });
  return Promise.all(
    enrollments.map(async (e) => ({
      ...e,
      lessons: e.course.modules.flatMap((m) => m.lessons),
      completed: await completedLessonIds(userId, e.course.id),
    })),
  );
}

// ───────────── Sehaj Paath ─────────────

export async function activePaath(userId: string) {
  return db.sehajPaath.findFirst({
    where: { userId },
    orderBy: { startedAt: "desc" },
    include: { readings: { select: { ang: true } } },
  });
}

export async function startPaath(userId: string, targetDay: string | null) {
  const current = await activePaath(userId);
  if (current && !current.completedAt) throw new ProgressError("A Sehaj Paath is already in progress");
  return db.sehajPaath.create({ data: { userId, targetDate: targetDay ? dayToDate(targetDay) : null } });
}

export async function recordAngs(userId: string, angs: number[], opts: { timeZone?: string | null; at?: Date } = {}) {
  if (angs.length === 0 || !angs.every(isValidAng)) throw new ProgressError("Invalid Ang");
  const paath = await activePaath(userId);
  if (!paath || paath.completedAt) throw new ProgressError("No Sehaj Paath in progress");
  const at = opts.at ?? new Date();
  await db.sehajPaathReading.createMany({
    data: angs.map((ang) => ({ paathId: paath.id, ang, readAt: at })),
    skipDuplicates: true,
  });
  await recordActivity(userId, at, await resolveTimeZone(userId, opts.timeZone));
  const count = await db.sehajPaathReading.count({ where: { paathId: paath.id } });
  if (count >= TOTAL_ANGS) {
    await db.sehajPaath.update({ where: { id: paath.id }, data: { completedAt: at } });
  }
  return { count, complete: count >= TOTAL_ANGS };
}

export async function unrecordAng(userId: string, ang: number) {
  const paath = await activePaath(userId);
  if (!paath || paath.completedAt) throw new ProgressError("No Sehaj Paath in progress");
  await db.sehajPaathReading.deleteMany({ where: { paathId: paath.id, ang } });
}
