import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "./db";

/**
 * Public, cacheable reads of PUBLISHED content. Anyone may read published lessons
 * without an account — learning is free. Tags are invalidated when a course is
 * published or revised (see teach/review actions).
 */
export const CATALOG_TAG = "catalog";
export const courseTag = (id: string) => `course:${id}`;

export async function getPublishedCourses() {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  return db.course.findMany({
    where: { status: "PUBLISHED", isTemplate: false },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, summary: true, level: true },
  });
}

export async function getPublishedCourse(slug: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const course = await db.course.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: {
          lessons: {
            orderBy: { position: "asc" },
            include: { blocks: { orderBy: { position: "asc" } } },
          },
        },
      },
    },
  });
  if (course) cacheTag(courseTag(course.id));
  return course;
}
export type PublishedCourse = NonNullable<Awaited<ReturnType<typeof getPublishedCourse>>>;
