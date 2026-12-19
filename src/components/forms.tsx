import { format, type Messages } from "@/i18n";

export const inputCls = "w-full rounded-md border border-border bg-surface px-3 py-2";
export const btnPrimary = "rounded-md bg-accent px-4 py-2 font-medium text-accent-fg";
export const btnSecondary = "rounded-md border border-border px-3 py-1.5";

/** English + Punjabi inputs for a LocalizedText field named `${name}_en` / `${name}_pa`. */
export function LocalizedFields({
  name, labelEn, labelPa, value, multiline = false, idPrefix, required = true,
}: {
  name: string; labelEn: string; labelPa: string; value?: unknown; multiline?: boolean; idPrefix: string;
  /** Whether the English field is required (Punjabi is always optional). */
  required?: boolean;
}) {
  const v = (value ?? {}) as Record<string, string | undefined>;
  const fields: [string, string, string][] = [["en", labelEn, "ltr"], ["pa", labelPa, "ltr"]];
  return (
    <>
      {fields.map(([lang, label]) => {
        const id = `${idPrefix}-${name}-${lang}`;
        return (
          <div key={lang} className="space-y-1">
            <label htmlFor={id} className="block text-sm font-medium">{label}</label>
            {multiline ? (
              <textarea id={id} name={`${name}_${lang}`} lang={lang} defaultValue={v[lang] ?? ""} rows={5} className={inputCls} required={required && lang === "en"} />
            ) : (
              <input id={id} name={`${name}_${lang}`} lang={lang} defaultValue={v[lang] ?? ""} className={inputCls} required={required && lang === "en"} />
            )}
          </div>
        );
      })}
    </>
  );
}

/** Shows the result of the last action (passed back as ?msg=&detail=). */
export function Flash({ msg, detail, t }: { msg?: string | string[]; detail?: string | string[]; t: Messages }) {
  if (typeof msg !== "string") return null;
  const d = typeof detail === "string" ? detail : "";
  const text: Record<string, string> = {
    saved: t.teach.saved,
    submitted: t.teach.submitHelp,
    locked: t.teach.locked,
    invalid: format(t.teach.invalid, { error: d }),
    "unknown-lines": format(t.teach.unknownLines, { ids: d }),
    "not-ready": `${t.teach.notReady} ${d}`,
    approved: t.status.PUBLISHED,
    "changes-requested": t.review.requestChanges,
    "notes-required": t.review.notesRequired,
  };
  if (!text[msg]) return null;
  const isError = ["locked", "invalid", "unknown-lines", "not-ready", "notes-required"].includes(msg);
  return (
    <p role={isError ? "alert" : "status"} data-testid="flash" className={`rounded-md border p-3 ${isError ? "border-red-700 text-red-800 dark:border-red-400 dark:text-red-300" : "border-border bg-surface"}`}>
      {text[msg]}
    </p>
  );
}
