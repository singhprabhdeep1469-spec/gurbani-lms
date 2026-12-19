import type { Metadata } from "next";
import { gradePractice } from "@/app/actions/learning";
import { btnPrimary, btnSecondary } from "@/components/forms";
import { TermView } from "@/components/term-view";
import { TimeZoneInput } from "@/components/time-zone-input";
import { format } from "@/i18n";
import { pickText } from "@/lib/localized";
import { GRADES, intervalLabel, NEW_CARD, review } from "@/lib/srs";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { cardForPractice, nextDueAt, practiceQueue } from "@/server/vocab";
import { getT, uiLocale } from "@/i18n/server";

export const metadata: Metadata = { title: "Practise vocabulary" };

export default async function PracticePage() {
  const user = await requireUser();
  const t = await getT();
  const locale = await uiLocale();
  const { dueIds, newIds } = await practiceQueue(user.id);
  const queue = [...dueIds, ...newIds];
  const card = queue.length ? await cardForPractice(queue[0]) : null;

  if (!card) {
    const [next, enrolledWithVocab] = await Promise.all([
      nextDueAt(user.id),
      db.enrollment.count({ where: { userId: user.id, course: { status: "PUBLISHED", vocab: { some: {} } } } }),
    ]);
    return (
      <div className="max-w-xl space-y-4">
        <h1 className="text-2xl font-semibold">{t.practice.title}</h1>
        <p role="status" data-testid="practice-done">{enrolledWithVocab ? t.practice.done : t.practice.noCourses}</p>
        {next && <p className="text-muted">{format(t.practice.nextDue, { when: next.toISOString().slice(0, 16).replace("T", " ") + " UTC" })}</p>}
      </div>
    );
  }

  const state = await db.vocabReviewState.findUnique({ where: { userId_cardId: { userId: user.id, cardId: card.id } } });
  const meaning = pickText(card.meaning, locale);
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">{t.practice.title}</h1>
      <p className="text-muted">{t.practice.intro}</p>
      <p className="text-sm" data-testid="practice-remaining">{format(t.practice.remaining, { n: queue.length })}</p>

      {/* key: a new card must start with its meaning hidden (no state carried over). */}
      <section key={card.id} className="space-y-4 rounded-md border border-border bg-surface p-6 text-center" aria-live="polite">
        <p className="text-sm text-muted">{pickText(card.course.title, locale).text}</p>
        <div data-testid="practice-term"><TermView term={card.display} t={t} large /></div>
        <details className="space-y-3">
          <summary className={`${btnSecondary} inline-block cursor-pointer`}>{t.practice.show}</summary>
          <p className="mt-3 text-xl" lang={meaning.lang} data-testid="practice-meaning">{meaning.text}</p>
          {card.line && (
            <figure className="mt-2 text-sm text-muted">
              <figcaption>{t.practice.lineContext}</figcaption>
              <blockquote lang="pa">{card.line.gurmukhi}</blockquote>
            </figure>
          )}
          <form action={gradePractice} className="mt-4 space-y-2">
            <input type="hidden" name="cardId" value={card.id} />
            <TimeZoneInput />
            <p className="font-medium">{t.practice.how}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {GRADES.map((g) => (
                <button key={g} name="grade" value={g} className={g === "GOOD" ? btnPrimary : btnSecondary}>
                  {t.practice[g]} <span className="block text-xs">{intervalLabel(review(state ?? NEW_CARD, g, new Date()).intervalDays)}</span>
                </button>
              ))}
            </div>
          </form>
        </details>
      </section>
    </div>
  );
}
