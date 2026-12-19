import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LessonBlocks } from "@/components/lesson-blocks";
import { LessonProgressControl } from "@/components/progress/lesson-progress-control";
import { getMessages } from "@/i18n";
import { pickText } from "@/lib/localized";
import { getPublishedCourse } from "@/server/catalog";

const t = getMessages("en");

export default async function LessonPage({ params }: PageProps<"/courses/[slug]/[lessonId]">) {
  const { slug, lessonId } = await params;
  const course = await getPublishedCourse(slug);
  if (!course) notFound();
  const lessons = course.modules.flatMap((m) => m.lessons);
  const index = lessons.findIndex((l) => l.id === lessonId);
  if (index < 0) notFound();
  const lesson = lessons[index];
  const prev = lessons[index - 1];
  const next = lessons[index + 1];

  return (
    <article className="space-y-8">
      <div className="space-y-1">
        <Link href={`/courses/${course.slug}`} className="text-sm underline">← {pickText(course.title, "en").text}</Link>
        <h1 className="text-2xl font-semibold">{pickText(lesson.title, "en").text}</h1>
      </div>
      <LessonBlocks blocks={lesson.blocks} locale="en" t={t} />
      <div className="border-t border-border pt-4">
        <Suspense fallback={null}>
          <LessonProgressControl lessonId={lesson.id} returnTo={`/courses/${course.slug}/${lesson.id}`} />
        </Suspense>
      </div>
      <nav aria-label="Lesson navigation" className="flex justify-between">
        {prev ? <Link href={`/courses/${course.slug}/${prev.id}`} className="underline">← {t.learn.previous}</Link> : <span />}
        {next ? <Link href={`/courses/${course.slug}/${next.id}`} className="underline">{t.learn.next} →</Link> : <span />}
      </nav>
    </article>
  );
}
