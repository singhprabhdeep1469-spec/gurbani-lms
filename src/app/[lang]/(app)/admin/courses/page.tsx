import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin-nav";
import { btnSecondary, inputCls } from "@/components/forms";
import { dateLocale, format } from "@/i18n";
import { getT, uiLocale } from "@/i18n/server";
import { can } from "@/lib/auth/rbac";
import { pickText } from "@/lib/localized";
import { requirePermission } from "@/server/session";
import { coursesForAdmin, MAX_OWNER_MESSAGE, MAX_REASON, type CourseFilter } from "@/server/takedown";
import { restore, takeDown } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).adminCourses.title };
}

const FILTERS: CourseFilter[] = ["live", "down", "all"];

export default async function AdminCoursesPage({ searchParams }: PageProps<"/[lang]/admin/courses">) {
  const user = await requirePermission("course.editAny");
  const t = await getT();
  const locale = await uiLocale();
  const { show, msg } = await searchParams;
  const filter: CourseFilter = FILTERS.includes(show as CourseFilter) ? (show as CourseFilter) : "live";
  const courses = await coursesForAdmin(filter);
  const message = typeof msg === "string" ? t.adminCourses.msg[msg as keyof typeof t.adminCourses.msg] : undefined;
  const nav = [
    ...(can(user.grants, "user.list") ? [{ href: "/admin/users", label: t.adminCourses.usersNav }] : []),
    { href: "/admin/courses", label: t.adminCourses.title },
  ];

  return (
    <section className="space-y-6">
      <AdminNav current="/admin/courses" links={nav} />
      <h1 className="text-2xl font-semibold">{t.adminCourses.title}</h1>
      <p className="max-w-2xl text-muted">{t.adminCourses.intro}</p>
      {message && <p role="status" className="rounded-md border border-border bg-surface p-3" data-testid="admin-msg">{message}</p>}
      <nav aria-label={t.adminCourses.title} className="flex gap-3 text-sm">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/courses?show=${f}`} aria-current={f === filter ? "true" : undefined} className={f === filter ? "font-semibold" : "underline"}>
            {t.adminCourses[f]}
          </Link>
        ))}
      </nav>
      {courses.length === 0 ? <p className="text-muted">{t.adminCourses.none}</p> : (
        <ul className="space-y-3">
          {courses.map((c) => {
            const title = pickText(c.title, locale).text;
            return (
              <li key={c.id} className="space-y-2 rounded-md border border-border bg-surface p-4" data-testid="admin-course">
                <p className="font-medium">
                  {c.status === "PUBLISHED" ? <Link href={`/courses/${c.slug}`} className="underline">{title}</Link> : title}
                  {" "}<span className="text-sm text-muted">· {t.status[c.status]}</span>
                </p>
                <p className="text-sm text-muted">
                  {c.owner ? c.owner.name || c.owner.email : t.review.formerAuthor}
                  {" · "}{format(t.adminCourses.learners, { n: c._count.enrollments })}
                  {" · "}{format(t.adminCourses.certificates, { n: c._count.certificates })}
                </p>
                {c.takenDown && (
                  <p className="text-sm">
                    {format(t.adminCourses.takenDownOn, { date: c.takenDown.at.toLocaleDateString(dateLocale(locale), { dateStyle: "medium" }), reason: c.takenDown.reason })}
                  </p>
                )}
                {c.status === "PUBLISHED" && (
                  <form action={takeDown} className="space-y-2">
                    <input type="hidden" name="courseId" value={c.id} />
                    <input type="hidden" name="show" value={filter} />
                    <label className="block text-sm">
                      {t.adminCourses.reason}
                      <input name="reason" required maxLength={MAX_REASON} className={`${inputCls} mt-1`} aria-label={`${t.adminCourses.reason}: ${title}`} />
                    </label>
                    {c.owner && (
                      <label className="block text-sm">
                        {t.adminCourses.ownerMessage}
                        <textarea name="ownerMessage" rows={2} maxLength={MAX_OWNER_MESSAGE} className={`${inputCls} mt-1`} aria-label={`${t.adminCourses.ownerMessage}: ${title}`} />
                      </label>
                    )}
                    <button className={btnSecondary}>{t.adminCourses.takeDown}</button>
                  </form>
                )}
                {c.status === "ARCHIVED" && c.publishedAt && (
                  <form action={restore}>
                    <input type="hidden" name="courseId" value={c.id} />
                    <input type="hidden" name="show" value={filter} />
                    <button className={btnSecondary}>{t.adminCourses.restore}</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
