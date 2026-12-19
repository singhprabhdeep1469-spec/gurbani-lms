import type { Messages } from "@/i18n";
import { pickText } from "@/lib/localized";
import { lineRefs, matchingPairsSchema, mcqOptionsSchema, type MatchingPair, type McqOption } from "@/lib/quiz";
import { db } from "@/server/db";
import { resolveLineWords, resolveTerm } from "@/server/terms";
import { TermView } from "./term-view";

/** Questions WITH answers — only for authors and reviewers (never on learner pages). */
export async function QuizAnswerKey({ blockId, locale, t }: { blockId: string; locale: string; t: Messages }) {
  const questions = await db.quizQuestion.findMany({ where: { blockId }, orderBy: { position: "asc" } });
  if (questions.length === 0) return <p className="text-muted">{t.quiz.noQuestions}</p>;
  const pairs = new Map(questions.filter((q) => q.type === "MATCHING").map((q) => [q.id, matchingPairsSchema.parse(q.options) as MatchingPair[]]));
  const resolved = await resolveLineWords(lineRefs([...pairs.values()].flat().map((p) => p.left)));
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-muted">{t.quiz.answerKey}</p>
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={q.id} data-testid="answer-key-question">
            <p className="font-medium">{i + 1}. {pickText(q.prompt, locale).text}</p>
            {q.type === "MCQ" && (
              <ul className="pl-4">
                {(mcqOptionsSchema.parse(q.options) as McqOption[]).map((o) => (
                  <li key={o.id}>{o.id === q.answer ? "✓ " : "· "}{pickText(o.text, locale).text}</li>
                ))}
              </ul>
            )}
            {q.type === "MATCHING" && (
              <ul className="space-y-1 pl-4">
                {pairs.get(q.id)!.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3">
                    <TermView term={resolveTerm(p.left, resolved)} t={t} /> → {pickText(p.right, locale).text}
                  </li>
                ))}
              </ul>
            )}
            {q.explanation != null && <p className="text-sm text-muted">{pickText(q.explanation, locale).text}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
