import "server-only";
import { notFound, redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { canEditCourse } from "@/lib/course-rules";
import { slugify } from "@/lib/localized";
import { db } from "./db";
import type { CurrentUser } from "./session";

/** Full course tree in display order. */
export function getCourseTree(courseId: string) {
  return db.course.findUnique({
    where: { id: courseId },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      modules: {
        orderBy: { position: "asc" },
        include: {
          lessons: {
            orderBy: { position: "asc" },
            include: { blocks: { orderBy: { position: "asc" }, include: { questions: { orderBy: { position: "asc" } } } } },
          },
        },
      },
      vocab: { orderBy: { position: "asc" } },
      reviews: { orderBy: { createdAt: "desc" }, take: 5, include: { reviewer: { select: { name: true, email: true } } } },
    },
  });
}
export type CourseTree = NonNullable<Awaited<ReturnType<typeof getCourseTree>>>;

/** Loads a course the user may edit now, or redirects with an explanation. */
export async function requireEditableCourse(user: CurrentUser, courseId: string) {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, ownerId: true, status: true, isTemplate: true, slug: true },
  });
  if (!course) notFound();
  if (!canEditCourse(user.grants, user.id, course)) {
    redirect(`/teach/courses/${courseId}?msg=locked`);
  }
  return course;
}

export async function courseIdOfModule(moduleId: string) {
  return (await db.module.findUnique({ where: { id: moduleId }, select: { courseId: true } }))?.courseId ?? notFound();
}

export async function courseIdOfLesson(lessonId: string) {
  const l = await db.lesson.findUnique({ where: { id: lessonId }, select: { module: { select: { courseId: true } } } });
  return l?.module.courseId ?? notFound();
}

export async function courseIdOfBlock(blockId: string) {
  const b = await db.lessonBlock.findUnique({
    where: { id: blockId },
    select: { lessonId: true, lesson: { select: { module: { select: { courseId: true } } } } },
  });
  return b ? { courseId: b.lesson.module.courseId, lessonId: b.lessonId } : notFound();
}

/** A slug that is not yet taken. */
export async function uniqueCourseSlug(title: string): Promise<string> {
  const base = slugify(title);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await db.course.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

type Positioned = "module" | "lesson" | "lessonBlock" | "quizQuestion";

/**
 * Swap an item with its neighbour. Positions are unique per parent, so the swap
 * parks one row at a temporary negative position inside a transaction.
 */
export async function moveItem(model: Positioned, id: string, direction: "up" | "down") {
  await db.$transaction(async (tx) => {
    const delegate = tx[model] as unknown as {
      findUnique: (a: object) => Promise<Record<string, unknown> | null>;
      findFirst: (a: object) => Promise<Record<string, unknown> | null>;
      update: (a: object) => Promise<unknown>;
    };
    const parentKey = model === "module" ? "courseId" : model === "lesson" ? "moduleId" : model === "lessonBlock" ? "lessonId" : "blockId";
    const item = await delegate.findUnique({ where: { id } });
    if (!item) return;
    const pos = item.position as number;
    const neighbour = await delegate.findFirst({
      where: { [parentKey]: item[parentKey], position: direction === "up" ? { lt: pos } : { gt: pos } },
      orderBy: { position: direction === "up" ? "desc" : "asc" },
    });
    if (!neighbour) return;
    await delegate.update({ where: { id }, data: { position: -1 - pos } });
    await delegate.update({ where: { id: neighbour.id }, data: { position: pos } });
    await delegate.update({ where: { id }, data: { position: neighbour.position } });
  });
}

/** Lines that exist AND come from a source whose licence a person has verified. */
export async function verifiedLineIds(lineIds: string[]): Promise<Set<string>> {
  const rows = await db.gurbaniLine.findMany({
    where: { id: { in: lineIds }, source: { licenseStatus: "VERIFIED_ALLOWED" } },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

/** Copy a template (or any course) into a new draft owned by `ownerId`. */
export async function copyCourse(sourceId: string, ownerId: string) {
  const src = await getCourseTree(sourceId);
  if (!src) notFound();
  const title = src.title as Record<string, string>;
  const slug = await uniqueCourseSlug(title.en ?? "course");
  return db.course.create({
    data: {
      slug,
      title: src.title as Prisma.InputJsonValue,
      summary: src.summary as Prisma.InputJsonValue,
      level: src.level,
      ownerId,
      copiedFromId: src.id,
      modules: {
        create: src.modules.map((m) => ({
          position: m.position,
          title: m.title as Prisma.InputJsonValue,
          lessons: {
            create: m.lessons.map((l) => ({
              position: l.position,
              slug: l.slug,
              title: l.title as Prisma.InputJsonValue,
              estimatedMinutes: l.estimatedMinutes,
              blocks: {
                create: l.blocks.map((b) => ({
                  position: b.position,
                  type: b.type,
                  contentKind: b.contentKind,
                  data: b.data as Prisma.InputJsonValue,
                  questions: {
                    create: b.questions.map((q) => ({
                      position: q.position,
                      type: q.type,
                      prompt: q.prompt as Prisma.InputJsonValue,
                      options: (q.options ?? undefined) as Prisma.InputJsonValue | undefined,
                      answer: (q.answer ?? undefined) as Prisma.InputJsonValue | undefined,
                      explanation: (q.explanation ?? undefined) as Prisma.InputJsonValue | undefined,
                    })),
                  },
                })),
              },
            })),
          },
        })),
      },
      vocab: {
        create: src.vocab.map((v) => ({
          position: v.position, lineId: v.lineId, wordIndex: v.wordIndex, term: v.term,
          meaning: v.meaning as Prisma.InputJsonValue,
        })),
      },
    },
  });
}

export async function nextPosition(model: Positioned, parent: Record<string, string>): Promise<number> {
  const delegate = db[model] as unknown as {
    aggregate: (a: object) => Promise<{ _max: { position: number | null } }>;
  };
  const agg = await delegate.aggregate({ where: parent, _max: { position: true } });
  return (agg._max.position ?? 0) + 1;
}

/** Who sent the course's open review request, if anyone (for the two-person rule). */
export async function openSubmitterId(courseId: string): Promise<string | null> {
  const open = await db.reviewRequest.findFirst({
    where: { courseId, decidedAt: null },
    orderBy: { createdAt: "desc" },
    select: { submittedById: true },
  });
  return open?.submittedById ?? null;
}
