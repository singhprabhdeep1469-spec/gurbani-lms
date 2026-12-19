import Link from "next/link";
import { notFound } from "next/navigation";
import { CoursePreview } from "@/components/course-preview";
import { getMessages } from "@/i18n";
import { can } from "@/lib/auth/rbac";
import { pickText } from "@/lib/localized";
import { getCourseTree } from "@/server/courses";
import { requireUser } from "@/server/session";

export default async function CoursePreviewPage({ params }: PageProps<"/teach/courses/[id]/preview">) {
  const user = await requireUser();
  const { id } = await params;
  const course = await getCourseTree(id);
  if (!course || (course.ownerId !== user.id && !can(user.grants, "course.editAny") && !can(user.grants, "course.review"))) notFound();
  const t = getMessages(user.locale);
  return (
    <div className="space-y-6">
      <Link href={`/teach/courses/${course.id}`} className="text-sm underline">← {t.teach.backToCourse}</Link>
      <h1 className="text-2xl font-semibold">{t.teach.preview}: {pickText(course.title, user.locale).text}</h1>
      <CoursePreview course={course} locale={user.locale} t={t} />
    </div>
  );
}
