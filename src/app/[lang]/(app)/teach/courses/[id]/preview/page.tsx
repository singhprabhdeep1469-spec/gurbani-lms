import Link from "next/link";
import { notFound } from "next/navigation";
import { CoursePreview } from "@/components/course-preview";
import { can } from "@/lib/auth/rbac";
import { pickText } from "@/lib/localized";
import { getCourseTree } from "@/server/courses";
import { requireUser } from "@/server/session";
import { getT, uiLocale } from "@/i18n/server";

export default async function CoursePreviewPage({ params }: PageProps<"/[lang]/teach/courses/[id]/preview">) {
  const user = await requireUser();
  const { id } = await params;
  const course = await getCourseTree(id);
  if (!course || (course.ownerId !== user.id && !can(user.grants, "course.editAny") && !can(user.grants, "course.review"))) notFound();
  const t = await getT();
  const locale = await uiLocale();
  return (
    <div className="space-y-6">
      <Link href={`/teach/courses/${course.id}`} className="text-sm underline">← {t.teach.backToCourse}</Link>
      <h1 className="text-2xl font-semibold">{t.teach.preview}: {pickText(course.title, locale).text}</h1>
      <CoursePreview course={course} locale={locale} t={t} />
    </div>
  );
}
