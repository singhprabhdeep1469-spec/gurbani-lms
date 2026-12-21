import type { Metadata } from "next";
import Link from "next/link";
import { btnPrimary } from "@/components/forms";
import { ProgressBar } from "@/components/progress-bar";
import { format } from "@/i18n";
import { pickText } from "@/lib/localized";
import { currentStreak, daysStudiedInWindow, localDay, nextLesson } from "@/lib/progress";
import { TOTAL_ANGS } from "@/lib/sehaj-paath";
import { certificatesForUnavailableCourses } from "@/server/certificates";
import { activePaath, activityDays, enrolledCourses } from "@/server/progress";
import { practiceQueue } from "@/server/vocab";
import { requireUser } from "@/server/session";
import { getT, uiLocale } from "@/i18n/server";

export const metadata: Metadata = { title: "My learning" };

export default async function DashboardPage() {
  const user = await requireUser();
  const t = await getT();
  const locale = await uiLocale();
  const [courses, days, paath, practice, unavailable] = await Promise.all([
    enrolledCourses(user.id), activityDays(user.id), activePaath(user.id), practiceQueue(user.id),
    certificatesForUnavailableCourses(user.id),
  ]);
  const toPractise = practice.dueIds.length + practice.newIds.length;
  const today = localDay(new Date(), user.timezone);
  const streak = currentStreak(days, today);
  const recent = daysStudiedInWindow(days, today, 30);

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-semibold">{format(t.dashboard.greeting, { name: user.name || user.email })}</h1>

      {/* Gentle and private: no rankings, no comparison with others. */}
      <section className="max-w-xl space-y-1 rounded-md border border-border bg-surface p-4" data-testid="rhythm">
        <h2 className="font-medium">{t.dashboard.rhythm}</h2>
        <p>
          {streak === 0 ? t.dashboard.streakNone : streak === 1 ? t.dashboard.streakOne : format(t.dashboard.streak, { n: streak })}
          {recent > 0 && <> · {format(t.dashboard.lastThirty, { n: recent })}</>}
        </p>
        <p className="text-sm text-muted">{t.dashboard.rhythmPrivate}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-medium">{t.dashboard.myCourses}</h2>
        {courses.length === 0 ? (
          <p className="text-muted">
            {t.dashboard.nothingYet} <Link href="/courses" className="underline">{t.dashboard.browse}</Link>
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {courses.map((e) => {
              const next = nextLesson(e.lessons, e.completed);
              return (
                <li key={e.course.id} className="space-y-3 rounded-md border border-border bg-surface p-4" data-testid="enrolled-course">
                  <h3 className="font-medium">{pickText(e.course.title, locale).text}</h3>
                  <ProgressBar
                    value={e.completed.size}
                    max={e.lessons.length}
                    label={format(t.progress.lessonsDone, { done: e.completed.size, total: e.lessons.length })}
                  />
                  {next ? (
                    <Link href={`/courses/${e.course.slug}/${next.id}`} className={`inline-block ${btnPrimary}`}>{t.dashboard.continue}</Link>
                  ) : (
                    <p>
                      ✓ {t.dashboard.completed} · <Link href={`/courses/${e.course.slug}`} className="underline">{t.dashboard.review}</Link>
                      {" · "}<Link href={`/certificates/${e.course.id}`} className="underline">{t.certificate.title}</Link>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {unavailable.length > 0 && (
        <section className="space-y-2" data-testid="unavailable-certificates">
          <h2 className="text-lg font-medium">{t.certificate.unavailableTitle}</h2>
          <ul className="list-disc ps-6">
            {unavailable.map((c) => (
              <li key={c.courseId}>
                <Link href={`/certificates/${c.courseId}`} className="underline">{pickText(c.course.title, locale).text}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="max-w-xl space-y-2 rounded-md border border-border bg-surface p-4" data-testid="practice-card">
        <h2 className="text-xl font-medium">{t.practice.dashboard}</h2>
        <p>{toPractise ? format(t.practice.dueCount, { n: toPractise }) : t.practice.noneDue}</p>
        {toPractise > 0 && <Link href="/practice" className={`inline-block ${btnPrimary}`}>{t.nav.practice}</Link>}
      </section>

      <section className="max-w-xl space-y-3 rounded-md border border-border bg-surface p-4">
        <h2 className="text-xl font-medium">{t.sehaj.title}</h2>
        {paath && !paath.completedAt ? (
          <ProgressBar value={paath.readings.length} max={TOTAL_ANGS} label={format(t.sehaj.progress, { read: paath.readings.length, total: TOTAL_ANGS })} />
        ) : (
          <p className="text-muted">{t.sehaj.intro}</p>
        )}
        <Link href="/sehaj-paath" className="underline">{t.sehaj.title} →</Link>
      </section>
    </div>
  );
}

