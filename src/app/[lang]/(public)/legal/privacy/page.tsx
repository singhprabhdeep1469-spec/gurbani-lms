import { getT } from "@/i18n/server";

// PLACEHOLDER: the real text must be written/reviewed by a qualified person (see docs/COMPLIANCE.md).
export default async function Page() {
  const t = await getT();
  return (
    <article className="prose max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">{t.legal.privacy}</h1>
      <p role="note" className="rounded-md border border-border bg-surface p-3">{t.legal.draft}</p>
    </article>
  );
}
