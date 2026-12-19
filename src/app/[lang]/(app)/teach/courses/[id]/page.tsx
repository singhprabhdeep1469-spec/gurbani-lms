import Link from "next/link";
import { notFound } from "next/navigation";
import { btnPrimary, btnSecondary, Flash, inputCls, LocalizedFields } from "@/components/forms";
import { format } from "@/i18n";
import { can } from "@/lib/auth/rbac";
import { canEditCourse, canRevise, canSubmitForReview } from "@/lib/course-rules";
import { pickText } from "@/lib/localized";
import { getCourseTree } from "@/server/courses";
import { requireUser } from "@/server/session";
import {
  addLesson, addModule, deleteLesson, deleteModule, moveLesson, moveModule,
  reviseCourse, submitForReview, updateCourse, updateModule, withdrawFromReview,
} from "../../actions";
import type { Messages } from "@/i18n";
import { getT, uiLocale } from "@/i18n/server";

async function MoveButtons({ action, idName, id, t, label }: {
  action: (f: FormData) => Promise<void>; idName: string; id: string; t: Messages; label: string;
}) {
  return (
    <span className="flex gap-1">
      {(["up", "down"] as const).map((dir) => (
        <form key={dir} action={action}>
          <input type="hidden" name={idName} value={id} />
          <input type="hidden" name="direction" value={dir} />
          <button className={btnSecondary} aria-label={`${dir === "up" ? t.teach.moveUp : t.teach.moveDown}: ${label}`}>
            {dir === "up" ? "↑" : "↓"}
          </button>
        </form>
      ))}
    </span>
  );
}

export default async function CourseEditorPage({ params, searchParams }: PageProps<"/[lang]/teach/courses/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { msg, detail } = await searchParams;
  const course = await getCourseTree(id);
  if (!course) notFound();
  const isOwner = course.ownerId === user.id;
  if (!isOwner && !can(user.grants, "course.editAny")) notFound();

  const t = await getT();
  const locale = await uiLocale();
  const editable = canEditCourse(user.grants, user.id, course);
  const title = pickText(course.title, locale).text;
  const lastDecision = course.reviews.find((r) => r.decidedAt && r.notes);

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <Link href="/teach" className="text-sm underline">← {t.teach.title}</Link>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="text-muted">
          <span data-testid="course-status">{t.status[course.status]}</span>
          {course.isTemplate && " · template"} · <Link href={`/teach/courses/${course.id}/preview`} className="underline">{t.teach.preview}</Link>
          {" · "}<Link href={`/teach/courses/${course.id}/vocab`} className="underline">{format(t.vocab.count, { n: course.vocab.length })}</Link>
          {course.status === "PUBLISHED" && <>{" · "}<Link href={`/teach/courses/${course.id}/certificates`} className="underline">{t.certificate.manageLink}</Link></>}
          {course.publishedAt && !course.isTemplate && (isOwner || can(user.grants, "course.editAny")) && (
            <>{" · "}<Link href={`/teach/courses/${course.id}/learners`} className="underline">{t.teachProgress.link}</Link></>
          )}
        </p>
      </div>
      <Flash msg={msg} detail={detail} t={t} />

      {lastDecision && course.status === "DRAFT" && (
        <section className="rounded-md border border-border bg-surface p-4">
          <h2 className="font-medium">{t.teach.reviewNotes}</h2>
          <p className="whitespace-pre-line">{lastDecision.notes}</p>
        </section>
      )}

      {/* Status actions */}
      <section className="space-y-2">
        {canSubmitForReview(user.grants, user.id, course) && (
          <form action={submitForReview}>
            <input type="hidden" name="courseId" value={course.id} />
            <button className={btnPrimary}>{t.teach.submit}</button>
            <p className="mt-1 text-sm text-muted">{t.teach.submitHelp}</p>
          </form>
        )}
        {course.status === "IN_REVIEW" && isOwner && (
          <form action={withdrawFromReview}>
            <input type="hidden" name="courseId" value={course.id} />
            <button className={btnSecondary}>{t.teach.withdraw}</button>
          </form>
        )}
        {canRevise(user.grants, user.id, course) && (
          <form action={reviseCourse}>
            <input type="hidden" name="courseId" value={course.id} />
            <button className={btnSecondary}>{t.teach.revise}</button>
            <p className="mt-1 text-sm text-muted">{t.teach.reviseHelp}</p>
          </form>
        )}
      </section>

      {editable && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium">{t.teach.details}</h2>
          <form action={updateCourse} className="max-w-xl space-y-3">
            <input type="hidden" name="courseId" value={course.id} />
            <LocalizedFields idPrefix="course" name="title" labelEn={t.teach.titleEn} labelPa={t.teach.titlePa} value={course.title} />
            <LocalizedFields idPrefix="course" name="summary" labelEn={t.teach.summaryEn} labelPa={t.teach.summaryPa} value={course.summary} multiline required={false} />
            <label htmlFor="level" className="block text-sm font-medium">{t.teach.level}</label>
            <select id="level" name="level" defaultValue={course.level} className={inputCls}>
              {(["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const).map((l) => <option key={l} value={l}>{t.levels[l]}</option>)}
            </select>
            <button className={btnPrimary}>{t.teach.save}</button>
          </form>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-medium">{t.teach.modules}</h2>
        <ol className="space-y-4">
          {course.modules.map((m, mi) => {
            const mTitle = pickText(m.title, locale).text;
            return (
              <li key={m.id} className="space-y-3 rounded-md border border-border bg-surface p-4" data-testid="module">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="me-auto font-medium">{mi + 1}. {mTitle}</h3>
                  {editable && <MoveButtons action={moveModule} idName="moduleId" id={m.id} t={t} label={mTitle} />}
                  {editable && (
                    <form action={deleteModule}>
                      <input type="hidden" name="moduleId" value={m.id} />
                      <button className={btnSecondary} aria-label={`${t.teach.delete}: ${mTitle}`}>{t.teach.delete}</button>
                    </form>
                  )}
                </div>
                {editable && (
                  <details>
                    <summary className="cursor-pointer text-sm">{t.teach.edit}</summary>
                    <form action={updateModule} className="mt-2 space-y-2">
                      <input type="hidden" name="moduleId" value={m.id} />
                      <LocalizedFields idPrefix={`m-${m.id}`} name="title" labelEn={t.teach.moduleTitleEn} labelPa={t.teach.moduleTitlePa} value={m.title} />
                      <button className={btnSecondary}>{t.teach.save}</button>
                    </form>
                  </details>
                )}
                <ol className="space-y-2 ps-4">
                  {m.lessons.map((l, li) => {
                    const lTitle = pickText(l.title, locale).text;
                    return (
                      <li key={l.id} className="flex flex-wrap items-center gap-2">
                        <Link href={`/teach/lessons/${l.id}`} className="me-auto underline-offset-4 hover:underline">
                          {mi + 1}.{li + 1} {lTitle}
                        </Link>
                        <span className="text-sm text-muted">{format(t.learn.minutes, { n: l.estimatedMinutes })} · {l.blocks.length}</span>
                        {editable && <MoveButtons action={moveLesson} idName="lessonId" id={l.id} t={t} label={lTitle} />}
                        {editable && (
                          <form action={deleteLesson}>
                            <input type="hidden" name="lessonId" value={l.id} />
                            <button className={btnSecondary} aria-label={`${t.teach.delete}: ${lTitle}`}>{t.teach.delete}</button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {editable && (
                  <form action={addLesson} className="space-y-2 border-t border-border pt-3">
                    <input type="hidden" name="moduleId" value={m.id} />
                    <LocalizedFields idPrefix={`nl-${m.id}`} name="title" labelEn={t.teach.lessonTitleEn} labelPa={t.teach.lessonTitlePa} />
                    <button className={btnSecondary}>{t.teach.addLesson}</button>
                  </form>
                )}
              </li>
            );
          })}
        </ol>
        {editable && (
          <form action={addModule} className="max-w-xl space-y-2">
            <input type="hidden" name="courseId" value={course.id} />
            <LocalizedFields idPrefix="nm" name="title" labelEn={t.teach.moduleTitleEn} labelPa={t.teach.moduleTitlePa} />
            <button className={btnPrimary}>{t.teach.addModule}</button>
          </form>
        )}
      </section>
    </div>
  );
}
