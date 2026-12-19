import type { Messages } from "@/i18n";
import { pickText } from "@/lib/localized";
import type { CourseTree } from "@/server/courses";
import { courseVocab } from "@/server/vocab";
import { LessonBlocks } from "./lesson-blocks";
import { TermView } from "./term-view";

/** The whole course on one page, rendered exactly as learners will see each lesson. */
export async function CoursePreview({ course, locale, t }: { course: CourseTree; locale: string; t: Messages }) {
  const vocab = await courseVocab(course.id);
  return (
    <div className="space-y-10">
      <p className="max-w-2xl">{pickText(course.summary, locale).text}</p>
      {course.modules.map((m, mi) => (
        <section key={m.id} className="space-y-6">
          <h2 className="text-xl font-semibold">{mi + 1}. {pickText(m.title, locale).text}</h2>
          {m.lessons.map((l, li) => (
            <article key={l.id} className="space-y-4 rounded-md border border-border bg-surface p-5">
              <h3 className="text-lg font-medium">{mi + 1}.{li + 1} {pickText(l.title, locale).text}</h3>
              <LessonBlocks blocks={l.blocks} locale={locale} t={t} mode="preview" />
            </article>
          ))}
        </section>
      ))}
      {vocab.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{t.vocab.title}</h2>
          <ul className="divide-y divide-border rounded-md border border-border bg-surface">
            {vocab.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 p-3">
                <TermView term={c.display} t={t} /> <span>{pickText(c.meaning, locale).text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
