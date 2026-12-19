import type { ContentKind } from "@/generated/prisma/enums";
import type { Messages } from "@/i18n";

const STYLES: Record<ContentKind, string> = {
  SCRIPTURE: "border-amber-700 text-amber-900 dark:border-amber-300 dark:text-amber-200",
  TRANSLATION: "border-sky-700 text-sky-900 dark:border-sky-300 dark:text-sky-200",
  COMMENTARY: "border-violet-700 text-violet-900 dark:border-violet-300 dark:text-violet-200",
  TEACHING: "border-border text-muted",
};

/** Visible label saying what kind of content a block is (scripture / commentary / …). */
export function ContentKindBadge({ kind, t }: { kind: ContentKind; t: Pick<Messages, "kinds" | "kindHelp"> }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${STYLES[kind]}`}
      title={t.kindHelp[kind]}
    >
      {t.kinds[kind]}
      <span className="sr-only">: {t.kindHelp[kind]}</span>
    </span>
  );
}
