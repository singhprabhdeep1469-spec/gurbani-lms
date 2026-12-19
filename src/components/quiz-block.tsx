import { submitQuiz } from "@/app/actions/learning";
import { btnPrimary, inputCls } from "@/components/forms";
import { TimeZoneInput } from "@/components/time-zone-input";
import { format, type Messages } from "@/i18n";
import { pickText } from "@/lib/localized";
import type { DisplayQuestion } from "@/server/quiz";
import { quizFeedback } from "@/server/quiz";
import { getCurrentUser } from "@/server/session";
import { TermView } from "./term-view";

/** The quiz form. Contains no answers: those stay on the server until after an attempt. */
export function QuizForm({ blockId, questions, locale, t }: { blockId: string; questions: DisplayQuestion[]; locale: string; t: Messages }) {
  if (questions.length === 0) return <p className="text-muted">{t.quiz.noQuestions}</p>;
  return (
    <form action={submitQuiz} className="space-y-6">
      <input type="hidden" name="blockId" value={blockId} />
      <TimeZoneInput />
      {questions.map((q, qi) => {
        const prompt = pickText(q.prompt, locale);
        return (
          <fieldset key={q.id} className="space-y-2">
            <legend className="font-medium">
              <span className="sr-only">{format(t.quiz.question, { n: qi + 1 })}: </span>
              <span lang={prompt.lang}>{qi + 1}. {prompt.text}</span>
            </legend>
            {q.type === "MCQ" &&
              q.options.map((o) => {
                const label = pickText(o.text, locale);
                return (
                  <label key={o.id} className="flex items-center gap-3">
                    <input type="radio" name={`q:${q.id}`} value={o.id} className="size-5" />
                    <span lang={label.lang}>{label.text}</span>
                  </label>
                );
              })}
            {q.type === "MATCHING" && (
              <ul className="space-y-3">
                {q.lefts.map((left, i) => (
                  <li key={i} className="grid items-center gap-2 sm:grid-cols-2">
                    <TermView term={left} t={t} />
                    <select name={`q:${q.id}:${i}`} aria-label={`${t.quiz.chooseMatch}: ${left?.text ?? ""}`} className={inputCls} defaultValue="">
                      <option value="">—</option>
                      {q.rights.map((r, ri) => (
                        <option key={ri} value={ri}>{pickText(r, locale).text}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
        );
      })}
      <button className={btnPrimary}>{t.quiz.submit}</button>
    </form>
  );
}

/** Per-learner results. Render inside <Suspense>. */
export async function QuizResult({ blockId, locale, t }: { blockId: string; locale: string; t: Messages }) {
  const user = await getCurrentUser();
  if (!user) return <p className="text-sm text-muted">{t.quiz.signIn}</p>;
  const fb = await quizFeedback(user.id, blockId);
  if (!fb) return null;
  const pct = (n: number) => Math.round(n * 100);
  return (
    <div role="status" className="space-y-3 rounded-md border border-border bg-surface p-4" data-testid="quiz-result">
      <p className="text-lg font-medium">{format(t.quiz.yourScore, { score: pct(fb.score) })}</p>
      <p className="text-sm text-muted">{format(t.quiz.best, { score: pct(fb.best), n: fb.attempts })}</p>
      <ol className="space-y-2">
        {fb.perQuestion.map((q) => (
          <li key={q.n}>
            <span className="font-medium">
              {q.n}. {q.correct ? `✓ ${t.quiz.correct}` : q.score > 0 ? format(t.quiz.partial, { score: pct(q.score) }) : `✗ ${t.quiz.incorrect}`}
            </span>
            {!q.correct && q.correctText && <span> · {format(t.quiz.rightAnswer, { answer: pickText(q.correctText, locale).text })}</span>}
            {q.explanation != null && <p className="text-sm">{pickText(q.explanation, locale).text}</p>}
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted">{t.quiz.tryAgain}</p>
    </div>
  );
}
