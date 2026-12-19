import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourseOutline, CourseProgress } from "@/components/progress/course-outline";
import { getMessages } from "@/i18n";
import { pickText } from "@/lib/localized";
import { getPublishedCourse } from "@/server/catalog";

const t = getMessages("en");

export default async function CoursePage({ params }: PageProps<"/courses/[slug]">) {
  const { slug } = await params;
  const course = await getPublishedCourse(slug);
  if (!course) notFound();
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">{pickText(course.title, "en").text}</h1>
        <p className="text-muted">{t.levels[course.level]}</p>
        <p className="max-w-2xl">{pickText(course.summary, "en").text}</p>
      </div>
      <Suspense fallback={<CourseOutline course={course} completed={new Set()} />}>
        <CourseProgress course={course} />
      </Suspense>
    </div>
  );
}
