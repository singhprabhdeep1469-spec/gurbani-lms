import { getMessages } from "@/i18n";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { DeleteForm } from "./delete-form";

export default async function AccountPage() {
  const user = await requireUser({ allowOnboarding: true });
  const t = getMessages(user.locale);
  const ownsCourses = (await db.course.count({ where: { ownerId: user.id } })) > 0;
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
        <a href="/api/account/export" className="inline-block rounded-md bg-accent px-4 py-2 font-medium text-accent-fg">
          {t.account.export}
        </a>
        <p className="text-sm text-muted">{t.account.exportHelp}</p>
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-medium">{t.account.delete}</h2>
        <p className="text-sm text-muted">{t.account.deleteHelp}</p>
        {ownsCourses && <p className="text-sm text-muted" data-testid="delete-help-teacher">{t.account.deleteHelpTeacher}</p>}
        <DeleteForm t={t.account} />
      </div>
    </section>
  );
}
