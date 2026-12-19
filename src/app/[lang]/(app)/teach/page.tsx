import type { Metadata } from "next";
import Link from "next/link";
import { btnPrimary, btnSecondary, Flash, LocalizedFields } from "@/components/forms";
import { pickText } from "@/lib/localized";
import { db } from "@/server/db";
import { requirePermission } from "@/server/session";
import { copyTemplate, createCourse } from "./actions";
import { getT, uiLocale } from "@/i18n/server";

export const metadata: Metadata = { title: "Teach" };

export default async function TeachPage({ searchParams }: PageProps<"/[lang]/teach">) {
  const user = await requirePermission("course.create");
  const t = await getT();
  const locale = await uiLocale();
  const { msg, detail } = await searchParams;
  const [courses, templates] = await Promise.all([
    db.course.findMany({
      where: { ownerId: user.id, isTemplate: false },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, status: true },
    }),
    db.course.findMany({ where: { isTemplate: true }, orderBy: { createdAt: "asc" }, select: { id: true, title: true, summary: true } }),
  ]);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-baseline gap-4">
        <h1 className="me-auto text-2xl font-semibold">{t.teach.title}</h1>
        <Link href="/teach/submissions" className="underline">{t.submissions.nav}</Link>
      </div>
      <Flash msg={msg} detail={detail} t={t} />

      <section className="space-y-3">
        <h2 className="text-xl font-medium">{t.teach.myCourses}</h2>
        {courses.length === 0 ? <p className="text-muted">{t.teach.none}</p> : (
          <ul className="space-y-2">
            {courses.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-md border border-border bg-surface p-3">
                <Link href={`/teach/courses/${c.id}`} className="font-medium underline-offset-4 hover:underline">
                  {pickText(c.title, locale).text}
                </Link>
                <span className="text-sm text-muted">{t.status[c.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-medium">{t.teach.newCourse}</h2>
        <form action={createCourse} className="max-w-xl space-y-3">
          <LocalizedFields idPrefix="new" name="title" labelEn={t.teach.titleEn} labelPa={t.teach.titlePa} />
          <LocalizedFields idPrefix="new" name="summary" labelEn={t.teach.summaryEn} labelPa={t.teach.summaryPa} multiline required={false} />
          <button className={btnPrimary}>{t.teach.create}</button>
        </form>
      </section>

      {templates.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium">{t.teach.templates}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {templates.map((tpl) => (
              <li key={tpl.id} className="space-y-2 rounded-md border border-border bg-surface p-4" data-testid="template">
                <h3 className="font-medium">{pickText(tpl.title, locale).text}</h3>
                <p className="text-sm text-muted">{pickText(tpl.summary, locale).text}</p>
                <form action={copyTemplate}>
                  <input type="hidden" name="templateId" value={tpl.id} />
                  <button className={btnSecondary}>{t.teach.useTemplate}</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
