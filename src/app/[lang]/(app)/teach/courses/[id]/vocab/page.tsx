import Link from "next/link";
import { notFound } from "next/navigation";
import { btnPrimary, btnSecondary, Flash, inputCls } from "@/components/forms";
import { TermView } from "@/components/term-view";
import { can } from "@/lib/auth/rbac";
import { canEditCourse } from "@/lib/course-rules";
import { pickText } from "@/lib/localized";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { courseVocab } from "@/server/vocab";
import { addVocabulary, deleteVocabulary } from "../../../actions";
import { getT, uiLocale } from "@/i18n/server";

export default async function VocabPage({ params, searchParams }: PageProps<"/[lang]/teach/courses/[id]/vocab">) {
  const user = await requireUser();
  const { id } = await params;
  const { msg, detail } = await searchParams;
  const course = await db.course.findUnique({ where: { id }, select: { id: true, title: true, ownerId: true, status: true, isTemplate: true } });
  if (!course || (course.ownerId !== user.id && !can(user.grants, "course.editAny") && !can(user.grants, "course.review"))) notFound();
  const t = await getT();
  const locale = await uiLocale();
  const editable = canEditCourse(user.grants, user.id, course);
  const cards = await courseVocab(course.id);

  return (
    <div className="max-w-3xl space-y-6">
      <Link href={`/teach/courses/${course.id}`} className="text-sm underline">← {pickText(course.title, locale).text}</Link>
      <h1 className="text-2xl font-semibold">{t.vocab.title}</h1>
      <p className="text-muted">{t.vocab.intro}</p>
      <Flash msg={msg} detail={detail} t={t} />
      {cards.length === 0 ? <p className="text-muted">{t.vocab.none}</p> : (
        <ul className="divide-y divide-border rounded-md border border-border bg-surface">
          {cards.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-4 p-3" data-testid="vocab-card">
              <TermView term={c.display} t={t} />
              <span className="me-auto">{pickText(c.meaning, locale).text}</span>
              {editable && (
                <form action={deleteVocabulary}>
                  <input type="hidden" name="cardId" value={c.id} />
                  <button className={btnSecondary}>{t.vocab.delete}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <form action={addVocabulary} className="space-y-2">
          <input type="hidden" name="courseId" value={course.id} />
          <label htmlFor="lines" className="block font-medium">{t.vocab.lines}</label>
          <textarea id="lines" name="lines" rows={6} required className={inputCls} aria-describedby="lines-help" />
          <p id="lines-help" className="text-sm text-muted">{t.vocab.help}</p>
          <button className={btnPrimary}>{t.vocab.add}</button>
        </form>
      )}
    </div>
  );
}
