import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { revokeCertificateAction } from "@/app/actions/certificates";
import { formatDate } from "@/components/certificates/certificate-card";
import { btnSecondary, Flash, inputCls } from "@/components/forms";
import { format } from "@/i18n";
import { pickText } from "@/lib/localized";
import { certificatesForCourse } from "@/server/certificates";
import { requirePermission } from "@/server/session";
import { getT, uiLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.certificate.manageTitle };
}

export default async function CourseCertificatesPage({ params, searchParams }: PageProps<"/[lang]/teach/courses/[id]/certificates">) {
  const t = await getT();
  const locale = await uiLocale();
  const user = await requirePermission("course.create");
  const { id } = await params;
  const { msg, detail } = await searchParams;
  const data = await certificatesForCourse(user, id);
  if (!data) notFound();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-muted"><Link href={`/teach/courses/${id}`} className="underline">{pickText(data.course.title, locale).text}</Link></p>
        <h1 className="text-3xl font-semibold">{t.certificate.manageTitle}</h1>
        <p className="mt-2 max-w-2xl">{t.certificate.manageIntro}</p>
      </div>
      <Flash msg={msg} detail={detail} t={t} />
      {data.certificates.length === 0 ? (
        <p className="text-muted">{t.certificate.none}</p>
      ) : (
        <ul className="space-y-3">
          {data.certificates.map((c) => (
            <li key={c.id} className="space-y-2 rounded-md border border-border bg-surface p-4" data-testid="issued-certificate">
              <p>
                <strong>{c.nameOnCertificate}</strong> · {formatDate(c.issuedAt, locale)} ·{" "}
                <Link href={`/verify/${c.verificationCode}`} className="font-mono underline">{c.verificationCode}</Link>
              </p>
              {c.revokedAt ? (
                <p className="text-red-800 dark:text-red-300">{format(t.certificate.revokedOn, { date: formatDate(c.revokedAt, locale) })}: {c.revokedReason}</p>
              ) : (
                <form action={revokeCertificateAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="courseId" value={id} />
                  <input type="hidden" name="certificateId" value={c.id} />
                  <div className="flex-1 space-y-1">
                    <label htmlFor={`reason-${c.id}`} className="block text-sm">{t.certificate.reason}</label>
                    <input id={`reason-${c.id}`} name="reason" required maxLength={500} className={inputCls} />
                  </div>
                  <button className={btnSecondary}>{t.certificate.revoke}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
