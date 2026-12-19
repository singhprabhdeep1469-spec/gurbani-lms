import { z } from "zod";
import type { LocalizedText } from "./localized";

/**
 * Quiz questions (stored in QuizQuestion) and grading. Pure functions only.
 *
 * Gurbani in quizzes: a "term" is either plain teaching text (a Gurmukhi letter, a
 * Punjabi word) or a reference to a word in a sourced line, written "@<lineId>#<wordIndex>"
 * by authors. References are resolved from the database at display time — Gurbani is
 * never typed into a quiz.
 */

export type Term = { text: string } | { lineId: string; wordIndex: number };

const LINE_REF = /^@([a-z0-9_-]+:[A-Za-z0-9_-]+)#(\d{1,3})$/;

export function parseTerm(input: string): Term | null {
  const s = input.trim();
  if (!s) return null;
  const m = s.match(LINE_REF);
  if (m) return { lineId: m[1], wordIndex: Number(m[2]) };
  if (s.startsWith("@")) return null; // malformed reference — refuse rather than show raw text
  return s.length <= 120 ? { text: s } : null;
}

export const lineRefs = (terms: Term[]) => terms.filter((t): t is { lineId: string; wordIndex: number } => "lineId" in t);

// ───────────── Stored shapes ─────────────

export const mcqOptionsSchema = z.array(z.object({ id: z.string(), text: z.record(z.string(), z.string()) })).min(2).max(8);
export const matchingPairsSchema = z
  .array(z.object({ id: z.string(), left: z.union([z.object({ text: z.string() }), z.object({ lineId: z.string(), wordIndex: z.number() })]), right: z.record(z.string(), z.string()) }))
  .min(2)
  .max(10);

export type McqOption = { id: string; text: LocalizedText };
export type MatchingPair = { id: string; left: Term; right: LocalizedText };

/**
 * Parses the MCQ authoring form: options one per line (English), optional Punjabi
 * lines in the same order, and the 1-based number of the correct option.
 */
export function parseMcqOptions(en: string, pa: string, correct: string) {
  const enLines = en.split("\n").map((s) => s.trim()).filter(Boolean);
  const paLines = pa.split("\n").map((s) => s.trim());
  if (enLines.length < 2 || enLines.length > 8) return { ok: false as const, error: "Give between 2 and 8 options, one per line." };
  const n = Number(correct);
  if (!Number.isInteger(n) || n < 1 || n > enLines.length) return { ok: false as const, error: "Choose which option number is correct." };
  const options: McqOption[] = enLines.map((text, i) => ({
    id: `o${i + 1}`,
    text: paLines[i] ? { en: text, pa: paLines[i] } : { en: text },
  }));
  return { ok: true as const, options, answer: `o${n}` };
}

/**
 * Parses "term = meaning" lines (used for matching questions and vocabulary).
 * A third part "= Punjabi meaning" is optional.
 */
export function parsePairs(input: string, { min = 1, max = 200 } = {}) {
  const lines = input.split("\n").map((s) => s.trim()).filter(Boolean);
  if (lines.length < min || lines.length > max) return { ok: false as const, error: `Give between ${min} and ${max} lines like "term = meaning".` };
  const pairs: { left: Term; right: LocalizedText }[] = [];
  for (const [i, line] of lines.entries()) {
    const [left, en, pa] = line.split("=").map((s) => s.trim());
    const term = left ? parseTerm(left) : null;
    if (!term || !en) return { ok: false as const, error: `Line ${i + 1}: write it as "term = meaning" (Gurbani words as @lineId#wordNumber).` };
    pairs.push({ left: term, right: pa ? { en, pa } : { en } });
  }
  return { ok: true as const, pairs };
}

// ───────────── Deterministic shuffle (so answers are not given away by order) ─────────────

function hash(seed: string): number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Same seed → same order, so the grader can reproduce what the learner saw. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  let s = hash(seed) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Right-hand column order for a matching question, as shown to learners. */
export const matchingRightOrder = (questionId: string, pairs: readonly { id: string }[]) =>
  seededShuffle(pairs.map((p) => p.id), `match:${questionId}`);

// ───────────── Grading ─────────────

export type GradableQuestion =
  | { id: string; type: "MCQ"; answer: string }
  | { id: string; type: "MATCHING"; pairs: readonly { id: string }[] };

/**
 * Learner answers, keyed by question id:
 *  - MCQ: the chosen option id
 *  - MATCHING: for each left row i (in author order), the index chosen in the shuffled right column
 */
export type Answers = Record<string, string | (number | null)[] | undefined>;

export interface QuestionResult {
  questionId: string;
  score: number; // 0..1
  correct: boolean;
}

export function gradeQuiz(questions: readonly GradableQuestion[], answers: Answers) {
  const results: QuestionResult[] = questions.map((q) => {
    const a = answers[q.id];
    if (q.type === "MCQ") {
      const ok = a === q.answer;
      return { questionId: q.id, score: ok ? 1 : 0, correct: ok };
    }
    const order = matchingRightOrder(q.id, q.pairs);
    const picks = Array.isArray(a) ? a : [];
    const right = q.pairs.filter((p, i) => {
      const pick = picks[i];
      return typeof pick === "number" && order[pick] === p.id;
    }).length;
    const score = q.pairs.length ? right / q.pairs.length : 0;
    return { questionId: q.id, score, correct: score === 1 };
  });
  const score = results.length ? results.reduce((s, r) => s + r.score, 0) / results.length : 0;
  return { score, results };
}

/** Reads learner answers from a submitted quiz form (q:<id> and q:<id>:<row>). */
export function answersFromForm(form: FormData, questions: readonly GradableQuestion[]): Answers {
  const answers: Answers = {};
  for (const q of questions) {
    if (q.type === "MCQ") {
      const v = form.get(`q:${q.id}`);
      answers[q.id] = typeof v === "string" ? v : undefined;
    } else {
      answers[q.id] = q.pairs.map((_, i) => {
        const raw = form.get(`q:${q.id}:${i}`);
        if (typeof raw !== "string" || raw === "") return null; // unanswered
        const v = Number(raw);
        return Number.isInteger(v) && v >= 0 && v < q.pairs.length ? v : null;
      });
    }
  }
  return answers;
}
