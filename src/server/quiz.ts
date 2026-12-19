import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { answersFromForm, gradeQuiz, lineRefs, matchingPairsSchema, matchingRightOrder, mcqOptionsSchema, type GradableQuestion, type MatchingPair, type McqOption } from "@/lib/quiz";
import { CATALOG_TAG } from "./catalog";
import { db } from "./db";
import { enroll, ProgressError, touchActivity } from "./progress";
import { resolveLineWords, resolveTerm, type ResolvedTerm } from "./terms";

/** A question as learners see it: no answer, matching right column shuffled. */
export type DisplayQuestion =
  | { id: string; type: "MCQ"; prompt: unknown; options: McqOption[] }
  | { id: string; type: "MATCHING"; prompt: unknown; lefts: (ResolvedTerm | null)[]; rights: unknown[] };

/** Learner-safe quiz content for the given QUIZ blocks (cached with published content). */
export async function getQuizzesForDisplay(blockIds: string[]): Promise<Record<string, DisplayQuestion[]>> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  if (blockIds.length === 0) return {};
  const questions = await db.quizQuestion.findMany({
    where: { blockId: { in: blockIds } },
    orderBy: { position: "asc" },
    select: { id: true, blockId: true, type: true, prompt: true, options: true }, // never `answer`
  });
  const pairsById = new Map(
    questions.filter((q) => q.type === "MATCHING").map((q) => [q.id, matchingPairsSchema.parse(q.options) as MatchingPair[]]),
  );
  const resolved = await resolveLineWords(lineRefs([...pairsById.values()].flat().map((p) => p.left)));
  const out: Record<string, DisplayQuestion[]> = {};
  for (const q of questions) {
    let dq: DisplayQuestion;
    if (q.type === "MCQ") {
      dq = { id: q.id, type: "MCQ", prompt: q.prompt, options: mcqOptionsSchema.parse(q.options) as McqOption[] };
    } else if (q.type === "MATCHING") {
      const pairs = pairsById.get(q.id)!;
      const byId = new Map(pairs.map((p) => [p.id, p]));
      dq = {
        id: q.id, type: "MATCHING", prompt: q.prompt,
        lefts: pairs.map((p) => resolveTerm(p.left, resolved)),
        rights: matchingRightOrder(q.id, pairs).map((id) => byId.get(id)!.right),
      };
    } else continue;
    (out[q.blockId] ??= []).push(dq);
  }
  return out;
}

function toGradable(q: { id: string; type: string; options: unknown; answer: unknown }): GradableQuestion | null {
  if (q.type === "MCQ") return { id: q.id, type: "MCQ", answer: String(q.answer) };
  if (q.type === "MATCHING") return { id: q.id, type: "MATCHING", pairs: matchingPairsSchema.parse(q.options) };
  return null;
}

export async function submitQuizAttempt(userId: string, blockId: string, form: FormData, timeZone?: string) {
  const block = await db.lessonBlock.findUnique({
    where: { id: blockId },
    select: {
      type: true,
      lesson: { select: { module: { select: { course: { select: { id: true, status: true } } } } } },
      questions: { orderBy: { position: "asc" }, select: { id: true, type: true, options: true, answer: true } },
    },
  });
  if (!block || block.type !== "QUIZ" || block.lesson.module.course.status !== "PUBLISHED") throw new ProgressError("Quiz not available");
  const questions = block.questions.map(toGradable).filter((q): q is GradableQuestion => !!q);
  const answers = answersFromForm(form, questions);
  const { score, results } = gradeQuiz(questions, answers);
  await db.quizAttempt.create({
    data: { userId, blockId, score, answers: { answers, results } as unknown as Prisma.InputJsonValue },
  });
  await enroll(userId, block.lesson.module.course.id); // taking part adds the course to "My learning"
  await touchActivity(userId, timeZone);
}

/** Latest and best attempt for the learner, with explanations to show after submitting. */
export async function quizFeedback(userId: string, blockId: string) {
  const [latest, best, count] = await Promise.all([
    db.quizAttempt.findFirst({ where: { userId, blockId }, orderBy: { submittedAt: "desc" } }),
    db.quizAttempt.aggregate({ where: { userId, blockId }, _max: { score: true } }),
    db.quizAttempt.count({ where: { userId, blockId } }),
  ]);
  if (!latest) return null;
  const questions = await db.quizQuestion.findMany({
    where: { blockId },
    orderBy: { position: "asc" },
    select: { id: true, type: true, options: true, answer: true, explanation: true },
  });
  const results = (latest.answers as { results?: { questionId: string; score: number; correct: boolean }[] }).results ?? [];
  return {
    score: latest.score,
    best: best._max.score ?? latest.score,
    attempts: count,
    perQuestion: questions.map((q, i) => {
      const r = results.find((x) => x.questionId === q.id);
      // The right answer is only revealed after an attempt.
      const correctText =
        q.type === "MCQ" ? (mcqOptionsSchema.parse(q.options) as McqOption[]).find((o) => o.id === q.answer)?.text : undefined;
      return { n: i + 1, correct: r?.correct ?? false, score: r?.score ?? 0, explanation: q.explanation, correctText };
    }),
  };
}
