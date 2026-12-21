import Link from "next/link";
import { notFound } from "next/navigation";
import { btnPrimary, btnSecondary, Flash, inputCls, LocalizedFields } from "@/components/forms";
import { LessonBlocks } from "@/components/lesson-blocks";
import { can } from "@/lib/auth/rbac";
import { AUTHORABLE_BLOCK_TYPES, type AuthorableBlockType } from "@/lib/blocks";
import { canEditCourse } from "@/lib/course-rules";
import { pickText } from "@/lib/localized";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { addBlock, addMatchingQuestion, addMcqQuestion, deleteBlock, deleteQuestion, moveBlock, updateBlock, updateLesson } from "../../actions";
import { BlockFields } from "./block-fields";
import type { Messages } from "@/i18n";
import { getT, uiLocale } from "@/i18n/server";

export default async function LessonEditorPage({ params, searchParams }: PageProps<"/[lang]/teach/lessons/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { msg, detail } = await searchParams;
  const lesson = await db.lesson.findUnique({
    where: { id },
    include: {
      blocks: { orderBy: { position: "asc" } },
      module: { select: { course: { select: { id: true, ownerId: true, status: true, isTemplate: true, title: true } } } },
    },
  });
  if (!lesson) notFound();
  const course = lesson.module.course;
  if (course.ownerId !== user.id && !can(user.grants, "course.editAny")) notFound();

  const t = await getT();
  const locale = await uiLocale();
  const questions = await db.quizQuestion.findMany({
    where: { blockId: { in: lesson.blocks.filter((b) => b.type === "QUIZ").map((b) => b.id) } },
    orderBy: { position: "asc" },
    select: { id: true, blockId: true, prompt: true },
  });
  const editable = canEditCourse(user.grants, user.id, course);
  const title = pickText(lesson.title, locale).text;

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Link href={`/teach/courses/${course.id}`} className="text-sm underline">← {pickText(course.title, locale).text}</Link>
        <h1 className="text-2xl font-semibold">{title}</h1>
      </div>
      <Flash msg={msg} detail={detail} t={t} />

      {editable && (
        <details className="rounded-md border border-border bg-surface p-4">
          <summary className="cursor-pointer font-medium">{t.teach.details}</summary>
          <form action={updateLesson} className="mt-3 max-w-xl space-y-3">
            <input type="hidden" name="lessonId" value={lesson.id} />
            <LocalizedFields idPrefix="lesson" name="title" labelEn={t.teach.lessonTitleEn} labelPa={t.teach.lessonTitlePa} value={lesson.title} />
            <label htmlFor="mins" className="block text-sm font-medium">{t.teach.minutes}</label>
            <input id="mins" name="estimatedMinutes" type="number" min={1} max={240} defaultValue={lesson.estimatedMinutes} className={inputCls} />
            <button className={btnPrimary}>{t.teach.save}</button>
          </form>
        </details>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-medium">{t.teach.blocks}</h2>
        {!editable && <LessonBlocks blocks={lesson.blocks} locale={locale} t={t} mode="preview" />}
        {editable && (
          <ol className="space-y-4">
            {lesson.blocks.map((b, i) => {
              const label = `${t.blockTypes[b.type]} ${i + 1}`;
              return (
                <li key={b.id} className="space-y-3 rounded-md border border-border bg-surface p-4" data-testid="editor-block">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="me-auto font-medium">{label} · {t.kinds[b.contentKind]}</span>
                    {(["up", "down"] as const).map((dir) => (
                      <form key={dir} action={moveBlock}>
                        <input type="hidden" name="blockId" value={b.id} />
                        <input type="hidden" name="direction" value={dir} />
                        <button className={btnSecondary} aria-label={`${dir === "up" ? t.teach.moveUp : t.teach.moveDown}: ${label}`}>{dir === "up" ? "↑" : "↓"}</button>
                      </form>
                    ))}
                    <form action={deleteBlock}>
                      <input type="hidden" name="blockId" value={b.id} />
                      <button className={btnSecondary} aria-label={`${t.teach.delete}: ${label}`}>{t.teach.delete}</button>
                    </form>
                  </div>
                  <LessonBlocks blocks={[b]} locale={locale} t={t} mode="preview" />
                  {b.type === "QUIZ" && (
                    <QuizEditor blockId={b.id} questions={questions.filter((q) => q.blockId === b.id)} locale={locale} t={t} />
                  )}
                  {(AUTHORABLE_BLOCK_TYPES as readonly string[]).includes(b.type) && (
                    <details>
                      <summary className="cursor-pointer text-sm">{t.teach.edit}</summary>
                      <form action={updateBlock} className="mt-3 space-y-3">
                        <input type="hidden" name="blockId" value={b.id} />
                        <BlockFields type={b.type as AuthorableBlockType} t={t} idPrefix={`b-${b.id}`} kind={b.contentKind} data={b.data as Record<string, unknown>} lessonId={lesson.id} />
                        <button className={btnPrimary}>{t.teach.save}</button>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {editable && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium">{t.teach.addBlock}</h2>
          {AUTHORABLE_BLOCK_TYPES.map((type) => (
            <details key={type} className="rounded-md border border-border bg-surface p-4">
              <summary className="cursor-pointer font-medium">{t.teach.addBlock}: {t.blockTypes[type]}</summary>
              <form action={addBlock} className="mt-3 space-y-3">
                <input type="hidden" name="lessonId" value={lesson.id} />
                <BlockFields type={type} t={t} idPrefix={`new-${type}`} lessonId={lesson.id} />
                <button className={btnPrimary}>{t.teach.addBlock}</button>
              </form>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

async function QuizEditor({
  blockId, questions, locale, t,
}: { blockId: string; questions: { id: string; prompt: unknown }[]; locale: string; t: Messages }) {
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <ul className="space-y-1">
        {questions.map((q, i) => (
          <li key={q.id} className="flex items-center gap-2">
            <span className="me-auto">{i + 1}. {pickText(q.prompt, locale).text}</span>
            <form action={deleteQuestion}>
              <input type="hidden" name="questionId" value={q.id} />
              <button className={btnSecondary} aria-label={`${t.teachQuiz.deleteQuestion} ${i + 1}`}>{t.teach.delete}</button>
            </form>
          </li>
        ))}
      </ul>
      <details>
        <summary className="cursor-pointer font-medium">{t.teachQuiz.addMcq}</summary>
        <form action={addMcqQuestion} className="mt-3 space-y-3">
          <input type="hidden" name="blockId" value={blockId} />
          <LocalizedFields idPrefix={`mcq-${blockId}`} name="prompt" labelEn={t.teachQuiz.promptEn} labelPa={t.teachQuiz.promptPa} />
          <label htmlFor={`mcq-${blockId}-oen`} className="block text-sm font-medium">{t.teachQuiz.optionsEn}</label>
          <textarea id={`mcq-${blockId}-oen`} name="options_en" rows={4} required className={inputCls} />
          <label htmlFor={`mcq-${blockId}-opa`} className="block text-sm font-medium">{t.teachQuiz.optionsPa}</label>
          <textarea id={`mcq-${blockId}-opa`} name="options_pa" rows={4} lang="pa" className={inputCls} />
          <label htmlFor={`mcq-${blockId}-c`} className="block text-sm font-medium">{t.teachQuiz.correct}</label>
          <input id={`mcq-${blockId}-c`} name="correct" type="number" min={1} max={8} required className={inputCls} />
          <label htmlFor={`mcq-${blockId}-ex`} className="block text-sm font-medium">{t.teachQuiz.explanationEn}</label>
          <textarea id={`mcq-${blockId}-ex`} name="explanation_en" rows={2} className={inputCls} />
          <button className={btnPrimary}>{t.teachQuiz.addMcq}</button>
        </form>
      </details>
      <details>
        <summary className="cursor-pointer font-medium">{t.teachQuiz.addMatching}</summary>
        <form action={addMatchingQuestion} className="mt-3 space-y-3">
          <input type="hidden" name="blockId" value={blockId} />
          <LocalizedFields idPrefix={`match-${blockId}`} name="prompt" labelEn={t.teachQuiz.promptEn} labelPa={t.teachQuiz.promptPa} />
          <label htmlFor={`match-${blockId}-pairs`} className="block text-sm font-medium">{t.teachQuiz.pairs}</label>
          <textarea id={`match-${blockId}-pairs`} name="pairs" rows={5} required className={inputCls} aria-describedby={`match-${blockId}-help`} />
          <p id={`match-${blockId}-help`} className="text-sm text-muted">{t.teachQuiz.pairsHelp}</p>
          <button className={btnPrimary}>{t.teachQuiz.addMatching}</button>
        </form>
      </details>
    </div>
  );
}
