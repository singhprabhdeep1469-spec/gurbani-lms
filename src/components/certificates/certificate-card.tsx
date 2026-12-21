import { dateLocale, format } from "@/i18n";
import { pickText } from "@/lib/localized";
import type { PublicCertificate } from "@/server/certificates";
import { qrSvg, verifyUrl } from "@/server/certificate-pdf-shared";
import { getT, uiLocale } from "@/i18n/server";

export const formatDate = (d: Date, locale = "en") => d.toLocaleDateString(dateLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The printable certificate. Deliberately contains no Gurbani, Ik Onkar or Khanda:
 * certificates get printed, filed and thrown away, so scripture does not belong on them.
 */
export async function CertificateCard({ cert }: { cert: PublicCertificate }) {
  const t = await getT();
  const locale = await uiLocale();
  const svg = await qrSvg(cert.verificationCode);
  const course = pickText(cert.course.title, locale);
  return (
    <article
      data-testid="certificate"
      className="certificate relative mx-auto aspect-[1.414] w-full max-w-3xl border-4 border-double border-accent bg-white p-8 text-center text-neutral-900 sm:p-12"
    >
      <h2 className="text-2xl font-semibold text-accent sm:text-3xl">{t.certificate.heading}</h2>
      <p className="mt-6">{t.certificate.records}</p>
      <p className="mt-3 text-2xl font-bold sm:text-3xl" data-testid="certificate-name">{cert.nameOnCertificate}</p>
      <p className="mt-3">{t.certificate.completed}</p>
      <p className="mt-3 text-xl font-semibold" lang={course.lang}>{course.text}</p>
      <p className="mt-3">{format(t.certificate.on, { date: formatDate(cert.issuedAt, locale) })}</p>
      <div className="mt-8 flex items-end justify-between gap-4 text-start text-xs">
        <div>
          <p>{t.certificate.code}: <span className="font-mono" data-testid="certificate-code">{cert.verificationCode}</span></p>
          <p className="break-all">{verifyUrl(cert.verificationCode)}</p>
          <p className="mt-2 text-neutral-600">{t.certificate.notQualification}</p>
        </div>
        <div className="h-24 w-24 shrink-0" aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
    </article>
  );
}
