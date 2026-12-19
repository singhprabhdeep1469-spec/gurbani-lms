import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { btnPrimary, inputCls } from "@/components/forms";
import { normalizeCode } from "@/lib/certificates";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.certificate.verifyTitle };
}

async function Lookup({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const { code } = await searchParams;
  if (typeof code !== "string" || !code.trim()) return null;
  const normalized = normalizeCode(code);
  if (normalized) redirect(`/verify/${normalized}`);
  return <p role="alert" data-testid="verify-error" className="text-red-800 dark:text-red-300">{t.certificate.badCode}</p>;
}

export default async function VerifyPage({ searchParams }: PageProps<"/[lang]/verify">) {
  const t = await getT();
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-3xl font-semibold">{t.certificate.verifyTitle}</h1>
      <p>{t.certificate.verifyIntro}</p>
      <form action="/verify" method="get" className="flex gap-2">
        <label htmlFor="code" className="sr-only">{t.certificate.code}</label>
        <input id="code" name="code" className={`${inputCls} font-mono uppercase`} autoComplete="off" spellCheck={false} required />
        <button className={btnPrimary}>{t.certificate.verifyButton}</button>
      </form>
      <Suspense>
        <Lookup searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
