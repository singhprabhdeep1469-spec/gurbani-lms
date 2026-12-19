import { pickText } from "@/lib/localized";
import { courseDeletionPlan } from "@/server/account";
import { requireUser } from "@/server/session";
import { DeleteForm } from "./delete-form";
import { getT, uiLocale } from "@/i18n/server";

export default async function AccountPage() {
  const user = await requireUser({ allowOnboarding: true });
  const t = await getT();
  const locale = await uiLocale();
  const plan = await courseDeletionPlan(user.id);
  const courseList = (courses: typeof plan.keep, testId: string) => (
    <ul className="list-disc ps-6 text-sm" data-testid={testId}>
      {courses.map((c) => <li key={c.id}>{pickText(c.title, locale).text}</li>)}
    </ul>
  );
  return (
    <section className="max-w-xl space-y-8">
      <h1 className="text-2xl font-semibold">{t.account.title}</h1>
      <div>
        <h2 className="font-medium">{t.dashboard.roles}</h2>
        <ul className="mt-2 flex flex-wrap gap-2" data-testid="roles">
          {user.grants.map((g) => (
            <li key={`${g.role}:${g.sangatId}`} className="rounded-full border border-border px-3 py-1 text-sm">
              {t.roles[g.role]}
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        {/* A file download from an API route, not a page: a plain link is right here. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/account/export" className="inline-block rounded-md bg-accent px-4 py-2 font-medium text-accent-fg">
          {t.account.export}
        </a>
        <p className="text-sm text-muted">{t.account.exportHelp}</p>
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-medium">{t.account.delete}</h2>
        <p className="text-sm text-muted">{t.account.deleteHelp}</p>
        {plan.remove.length > 0 && (
          <>
            <p className="text-sm">{t.account.coursesRemoved}</p>
            {courseList(plan.remove, "courses-removed")}
          </>
        )}
        {plan.keep.length > 0 && (
          <>
            <p className="text-sm">{t.account.coursesKept}</p>
            {courseList(plan.keep, "courses-kept")}
          </>
        )}
        <DeleteForm t={t.account} />
      </div>
    </section>
  );
}
