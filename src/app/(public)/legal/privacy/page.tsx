import { getMessages } from "@/i18n";

const t = getMessages("en");

// PLACEHOLDER: the real text must be written/reviewed by a qualified person (see docs/COMPLIANCE.md).
export default function Page() {
  return (
    <article className="prose max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">{t.legal.privacy}</h1>
      <p role="note" className="rounded-md border border-border bg-surface p-3">{t.legal.draft}</p>
    </article>
  );
}
