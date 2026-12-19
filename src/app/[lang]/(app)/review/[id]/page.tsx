import Link from "next/link";
import { notFound } from "next/navigation";
import { CoursePreview } from "@/components/course-preview";
import { btnPrimary, btnSecondary, Flash, inputCls } from "@/components/forms";
import { format } from "@/i18n";
import { canDecideReview } from "@/lib/course-rules";
import { pickText } from "@/lib/localized";
import { getCourseTree, openSubmitterId } from "@/server/courses";
import { requirePermission } from "@/server/session";
import { approveCourse, requestChanges } from "../actions";
import { getT, uiLocale } from "@/i18n/server";

export default async function ReviewCoursePage({ params, searchParams }: PageProps<"/[lang]/review/[id]">) {
  const user = await requirePermission("course.review");
  const { id } = await params;
  const { msg } = await searchParams;
  const course = await getCourseTree(id);
  if (!course || course.status !== "IN_REVIEW") notFound();
  const t = await getT();
  const locale = await uiLocale();
  const canDecide = canDecideReview(user.grants, user.id, course, await openSubmitterId(course.id));

  return (
    <div className="space-y-8">
      <Link href="/review" className="text-sm underline">← {t.review.title}</Link>
      <div>
        <h1 className="text-2xl font-semibold">{pickText(course.title, locale).text}</h1>
        <p className="text-muted">{format(t.review.by, { name: course.owner?.name || course.owner?.email || t.review.formerAuthor })}</p>
      </div>
      <Flash msg={msg} t={t} />
      <CoursePreview course={course} locale={locale} t={t} />

      <section className="space-y-4 rounded-md border-2 border-accent p-5">
        {!canDecide ? <p>{t.review.ownCourse}</p> : (
          <>
            <h2 className="font-medium">{t.review.checklist}</h2>
            <ul className="list-disc space-y-1 ps-6">
              <li>{t.review.check1}</li><li>{t.review.check2}</li><li>{t.review.check3}</li><li>{t.review.check4}</li>
              <li>{t.review.check5}</li><li>{t.review.check6}</li>
            </ul>
            <form className="space-y-3">
              <input type="hidden" name="courseId" value={course.id} />
              <label htmlFor="notes" className="block text-sm font-medium">{t.review.notes}</label>
              <textarea id="notes" name="notes" rows={4} className={inputCls} />
              <div className="flex flex-wrap gap-3">
                <button formAction={approveCourse} className={btnPrimary}>{t.review.approve}</button>
                <button formAction={requestChanges} className={btnSecondary}>{t.review.requestChanges}</button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
