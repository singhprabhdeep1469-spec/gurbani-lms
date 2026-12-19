import { format, type Messages } from "@/i18n";
import type { ResolvedTerm } from "@/server/terms";

/** A vocabulary/quiz term. Gurbani words are marked and credited to their source. */
export function TermView({ term, t, large = false }: { term: ResolvedTerm | null; t: Messages; large?: boolean }) {
  if (!term) return <span className="text-muted">{t.quiz.wordNotAvailable}</span>;
  return (
    <span className="inline-flex flex-col">
      <span lang="pa" className={large ? "text-4xl" : "text-xl"} style={{ fontFamily: "'Noto Sans Gurmukhi', var(--font-sans)" }}>
        {term.text}
      </span>
      {term.gurbani && (
        <span className="text-xs text-muted" title={term.gurbani.attribution}>
          {format(t.quiz.fromAng, { ang: term.gurbani.ang })} · {term.gurbani.attribution}
        </span>
      )}
    </span>
  );
}
