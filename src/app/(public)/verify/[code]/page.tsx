import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CertificateCard, formatDate } from "@/components/certificates/certificate-card";
import { PrintButton } from "@/components/certificates/print-button";
import { btnPrimary, btnSecondary } from "@/components/forms";
import { format, getMessages } from "@/i18n";
import { normalizeCode } from "@/lib/certificates";
import { pickText } from "@/lib/localized";
import { canRenderPdf } from "@/server/certificate-pdf";
import { certificateByCode } from "@/server/certificates";

const t = getMessages("en");

// A certificate is visible to anyone with the link, but must not be indexed or listed.
export const metadata: Metadata = { title: t.certificate.verifyTitle, robots: { index: false, follow: false } };

async function Verification({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCode(decodeURIComponent(raw));
  if (!code) notFound();
  if (code !== raw) redirect(`/verify/${code}`);
  const cert = await certificateByCode(code);
  if (!cert) {
    return <p role="status" data-testid="verify-result" className="rounded-md border border-border bg-surface p-4">{t.certificate.notFound}</p>;
  }
  const course = pickText(cert.course.title, "en").text;
  if (cert.revokedAt) {
    return (
      <div role="status" data-testid="verify-result" className="rounded-md border-2 border-red-700 p-4 text-red-800 dark:border-red-400 dark:text-red-300">
        <p className="text-xl font-semibold">✗ {t.certificate.revoked}</p>
        <p>{format(t.certificate.revokedDetail, { date: formatDate(cert.revokedAt) })}</p>
      </div>
    );
  }
  const pdfOk = await canRenderPdf(cert);
  return (
    <div className="space-y-6">
      <div role="status" data-testid="verify-result" className="rounded-md border-2 border-green-700 p-4 print:hidden dark:border-green-400">
        <p className="text-xl font-semibold">✓ {t.certificate.valid}</p>
        <p>
          <strong>{cert.nameOnCertificate}</strong> — {format(t.certificate.validDetail, { date: formatDate(cert.issuedAt), course })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton label={t.certificate.print} className={btnPrimary} />
        {pdfOk ? (
          <a href={`/api/certificates/${cert.verificationCode}/pdf`} className={btnSecondary} data-testid="pdf-link">{t.certificate.downloadPdf}</a>
        ) : (
          <p className="text-sm text-muted">{t.certificate.pdfUnavailable}</p>
        )}
      </div>
      <CertificateCard cert={cert} />
    </div>
  );
}

export default function VerifyCertificatePage({ params }: PageProps<"/verify/[code]">) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold print:hidden">{t.certificate.verifyTitle}</h1>
      <Suspense fallback={<p className="text-muted">…</p>}>
        <Verification params={params} />
      </Suspense>
    </div>
  );
}
