import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourseOutline, CourseProgress } from "@/components/progress/course-outline";
import { pickText } from "@/lib/localized";
import { getPublishedCourse } from "@/server/catalog";
import { getT, uiLocale } from "@/i18n/server";
import { dateLocale, format } from "@/i18n";
import { OFFLINE_DAYS } from "@/lib/offline";
import { SaveOffline } from "@/components/offline/save-offline";

export default async function CoursePage({ params }: PageProps<"/[lang]/courses/[slug]">) {
  const t = await getT();
  const locale = await uiLocale();
  const { slug } = await params;
  const course = await getPublishedCourse(slug);
  if (!course) notFound();
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">{pickText(course.title, locale).text}</h1>
        <p className="text-muted">{t.levels[course.level]}</p>
        <p className="max-w-2xl">{pickText(course.summary, locale).text}</p>
      </div>
      <Suspense fallback={<CourseOutline course={course} completed={new Set()} />}>
        <CourseProgress course={course} />
      </Suspense>
      <SaveOffline
        slug={course.slug}
        title={pickText(course.title, locale).text}
        dateLocale={dateLocale(locale)}
        labels={{ ...t.offline, help: format(t.offline.help, { days: OFFLINE_DAYS }) }}
      />
    </div>
  );
}
