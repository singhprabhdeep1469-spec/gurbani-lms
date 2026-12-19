import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { issueMyCertificate } from "@/app/actions/certificates";
import { btnPrimary, inputCls } from "@/components/forms";
import { format } from "@/i18n";
import { PASS_MARK } from "@/lib/certificates";
import { pickText } from "@/lib/localized";
import { certificateStatus, verifyUrl } from "@/server/certificates";
import { requireUser } from "@/server/session";
import { getT, uiLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.certificate.title };
}

export default async function MyCertificatePage({ params, searchParams }: PageProps<"/[lang]/certificates/[courseId]">) {
  const t = await getT();
  const locale = await uiLocale();
  const user = await requireUser();
  const { courseId } = await params;
  const { error } = await searchParams;
  const status = await certificateStatus(user.id, courseId);
  if (!status) notFound();
  const { course, certificate } = status;
  const title = pickText(course.title, locale).text;
  const lessonTitle = new Map(status.lessons.map((l) => [l.id, pickText(l.title, locale).text]));
  const errorText = typeof error === "string" ? t.certificate.errors[error as keyof typeof t.certificate.errors] : undefined;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <p className="text-muted">
          {course.status === "PUBLISHED" ? <Link href={`/courses/${course.slug}`} className="underline">{title}</Link> : title}
        </p>
        <h1 className="text-3xl font-semibold">{t.certificate.title}</h1>
      </div>
      {course.status !== "PUBLISHED" && <p data-testid="course-unavailable">{t.certificate.unavailableNote}</p>}
      {errorText && <p role="alert" data-testid="certificate-error" className="rounded-md border border-red-700 p-3 text-red-800 dark:border-red-400 dark:text-red-300">{errorText}</p>}

      {certificate?.revokedAt ? (
        <p data-testid="certificate-revoked">{t.certificate.revokedForYou}</p>
      ) : certificate ? (
        <div className="space-y-3 rounded-md border border-border bg-surface p-4" data-testid="certificate-issued">
          <p className="font-medium">{t.certificate.issued}</p>
          <p>{t.certificate.code}: <span className="font-mono">{certificate.verificationCode}</span></p>
          <p className="break-all text-sm">{t.certificate.link}: {verifyUrl(certificate.verificationCode)}</p>
          <Link href={`/verify/${certificate.verificationCode}`} className={`inline-block ${btnPrimary}`}>{t.certificate.view}</Link>
          <p className="text-sm text-muted">{t.certificate.publicNotice}</p>
        </div>
      ) : !status.eligible ? (
        <div className="space-y-4" data-testid="certificate-not-yet">
          <p>{format(t.certificate.notYet, { pass: Math.round(PASS_MARK * 100) })}</p>
          {status.missingLessons.length > 0 && (
            <section>
              <h2 className="font-medium">{t.certificate.lessonsLeft}</h2>
              <ul className="list-disc ps-6">
                {status.missingLessons.map((id) => (
                  <li key={id}><Link href={`/courses/${course.slug}/${id}`} className="underline">{lessonTitle.get(id)}</Link></li>
                ))}
              </ul>
            </section>
          )}
          {status.quizzesBelow.length > 0 && (
            <section>
              <h2 className="font-medium">{t.certificate.quizzesLeft}</h2>
              <ul className="list-disc ps-6">
                {status.quizzesBelow.map((q) => (
                  <li key={q.blockId}>
                    <Link href={`/courses/${course.slug}/${q.lessonId}`} className="underline">{lessonTitle.get(q.lessonId)}</Link>{" "}
                    ({q.best === null ? t.certificate.notTried : `${Math.round(q.best * 100)}%`})
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <form action={issueMyCertificate} className="space-y-4 rounded-md border border-border bg-surface p-4">
          <p className="font-medium">{t.certificate.ready}</p>
          <input type="hidden" name="courseId" value={course.id} />
          <div className="space-y-1">
            <label htmlFor="cert-name" className="block font-medium">{t.certificate.nameLabel}</label>
            <input id="cert-name" name="name" defaultValue={user.name} className={inputCls} required minLength={2} maxLength={80} aria-describedby="cert-name-help" />
            <p id="cert-name-help" className="text-sm text-muted">{t.certificate.nameHelp}</p>
          </div>
          <p className="rounded-md border border-border p-3" id="cert-public">{t.certificate.publicNotice}</p>
          <label className="flex items-start gap-2">
            <input type="checkbox" name="public" required className="mt-1" aria-describedby="cert-public" />
            <span>{t.certificate.consent}</span>
          </label>
          <button className={btnPrimary}>{t.certificate.issue}</button>
        </form>
      )}
    </div>
  );
}
