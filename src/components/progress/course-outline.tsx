import Link from "next/link";
import { enrollInCourse } from "@/app/actions/progress";
import { btnPrimary } from "@/components/forms";
import { ProgressBar } from "@/components/progress-bar";
import { format } from "@/i18n";
import { pickText } from "@/lib/localized";
import { nextLesson } from "@/lib/progress";
import type { PublishedCourse } from "@/server/catalog";
import { completedLessonIds, isEnrolled } from "@/server/progress";
import { getCurrentUser } from "@/server/session";
import { getT, uiLocale } from "@/i18n/server";

/** Lesson list; shows ✓ for completed lessons when a set is given. */
export async function CourseOutline({ course, completed }: { course: PublishedCourse; completed: ReadonlySet<string> }) {
  const t = await getT();
  const locale = await uiLocale();
  return (
    <nav aria-label={t.learn.lessons} className="space-y-6">
      {course.modules.map((m, mi) => (
        <section key={m.id}>
          <h2 className="text-xl font-medium">{mi + 1}. {pickText(m.title, locale).text}</h2>
          <ol className="mt-2 space-y-1 ps-4">
            {m.lessons.map((l, li) => {
              const done = completed.has(l.id);
              return (
                <li key={l.id} data-testid={done ? "lesson-done" : "lesson-todo"}>
                  <span aria-hidden className="inline-block w-5">{done ? "✓" : ""}</span>
                  <Link href={`/courses/${course.slug}/${l.id}`} className="underline-offset-4 hover:underline">
                    {mi + 1}.{li + 1} {pickText(l.title, locale).text}
                  </Link>{" "}
                  <span className="text-sm text-muted">
                    · {format(t.learn.minutes, { n: l.estimatedMinutes })}
                    {done && <span className="sr-only">, {t.progress.done}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </nav>
  );
}

/** Per-learner progress panel + outline with ticks. Render inside <Suspense>. */
export async function CourseProgress({ course }: { course: PublishedCourse }) {
  const t = await getT();
  const locale = await uiLocale();
  const user = await getCurrentUser();
  const lessons = course.modules.flatMap((m) => m.lessons);
  if (!user) {
    return (
      <>
        {lessons[0] && (
          <Link href={`/courses/${course.slug}/${lessons[0].id}`} className={`inline-block ${btnPrimary} px-5 py-3`}>
            {t.learn.start}
          </Link>
        )}
        <CourseOutline course={course} completed={new Set()} />
      </>
    );
  }
  const [completed, enrolled] = await Promise.all([completedLessonIds(user.id, course.id), isEnrolled(user.id, course.id)]);
  const next = nextLesson(lessons, completed);
  return (
    <>
      <div className="max-w-xl space-y-3 rounded-md border border-border bg-surface p-4" data-testid="course-progress">
        {enrolled || completed.size > 0 ? (
          <>
            <ProgressBar value={completed.size} max={lessons.length} label={format(t.progress.lessonsDone, { done: completed.size, total: lessons.length })} />
            {next ? (
              <Link href={`/courses/${course.slug}/${next.id}`} className={`inline-block ${btnPrimary}`}>
                {format(t.progress.continue, { lesson: pickText(next.title, locale).text })}
              </Link>
            ) : (
              <>
                <p className="font-medium">{t.progress.courseComplete}</p>
                <Link href={`/certificates/${course.id}`} className={`inline-block ${btnPrimary}`} data-testid="certificate-link">{t.certificate.get}</Link>
              </>
            )}
          </>
        ) : (
          <form action={enrollInCourse} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="courseId" value={course.id} />
            <button className={btnPrimary}>{t.progress.enroll}</button>
            {lessons[0] && <Link href={`/courses/${course.slug}/${lessons[0].id}`} className="underline">{t.learn.start}</Link>}
            <p className="w-full text-sm text-muted">{t.progress.teacherSees}</p>
          </form>
        )}
      </div>
      <CourseOutline course={course} completed={completed} />
    </>
  );
}
