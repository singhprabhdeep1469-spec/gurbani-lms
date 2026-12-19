import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { lineRefs, parsePairs, type Term } from "@/lib/quiz";
import { NEW_CARD, NEW_CARDS_PER_DAY, review, type Grade } from "@/lib/srs";
import { db } from "./db";
import { ProgressError, touchActivity } from "./progress";
import { invalidLineRefs, resolveLineWords, resolveTerm } from "./terms";

const termOf = (c: { lineId: string | null; wordIndex: number | null; term: string | null }): Term =>
  c.lineId != null && c.wordIndex != null ? { lineId: c.lineId, wordIndex: c.wordIndex } : { text: c.term ?? "" };

/** Course vocabulary with display text resolved. */
export async function courseVocab(courseId: string) {
  const cards = await db.vocabCard.findMany({ where: { courseId }, orderBy: { position: "asc" } });
  const resolved = await resolveLineWords(lineRefs(cards.map(termOf)));
  return cards.map((c) => ({ ...c, display: resolveTerm(termOf(c), resolved) }));
}

export async function addVocab(courseId: string, input: string) {
  const parsed = parsePairs(input, { min: 1, max: 200 });
  if (!parsed.ok) throw new ProgressError(parsed.error);
  const bad = await invalidLineRefs(parsed.pairs.map((p) => p.left));
  if (bad.length) throw new ProgressError(`Not words in verified Gurbani lines: ${bad.join(", ")}`);
  const max = await db.vocabCard.aggregate({ where: { courseId }, _max: { position: true } });
  const start = (max._max.position ?? 0) + 1;
  await db.vocabCard.createMany({
    data: parsed.pairs.map((p, i) => ({
      courseId,
      position: start + i,
      ...("text" in p.left ? { term: p.left.text } : { lineId: p.left.lineId, wordIndex: p.left.wordIndex }),
      meaning: p.right as Prisma.InputJsonValue,
    })),
    skipDuplicates: true,
  });
}

// ───────────── Practice (learner) ─────────────

const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const practiceCourses = (userId: string) => ({ status: "PUBLISHED" as const, enrollments: { some: { userId } } });

/** Due reviews plus a gentle number of new cards from the learner's enrolled courses. */
export async function practiceQueue(userId: string, now = new Date()) {
  const [due, introducedToday] = await Promise.all([
    db.vocabReviewState.findMany({
      where: { userId, dueAt: { lte: now }, card: { course: practiceCourses(userId) } },
      orderBy: { dueAt: "asc" },
      select: { cardId: true },
      take: 200,
    }),
    db.vocabReviewState.count({ where: { userId, introducedAt: { gte: startOfUtcDay(now) } } }),
  ]);
  const newAllowance = Math.max(0, NEW_CARDS_PER_DAY - introducedToday);
  const fresh = newAllowance
    ? await db.vocabCard.findMany({
        where: { course: practiceCourses(userId), states: { none: { userId } } },
        orderBy: [{ courseId: "asc" }, { position: "asc" }],
        select: { id: true },
        take: newAllowance,
      })
    : [];
  return { dueIds: due.map((d) => d.cardId), newIds: fresh.map((c) => c.id) };
}

export async function cardForPractice(cardId: string) {
  const card = await db.vocabCard.findUnique({
    where: { id: cardId },
    include: {
      course: { select: { title: true } },
      line: { select: { gurmukhi: true, ang: true, source: { select: { attribution: true, licenseStatus: true } } } },
    },
  });
  if (!card) return null;
  const resolved = await resolveLineWords(lineRefs([termOf(card)]));
  const verifiedLine = card.line?.source.licenseStatus === "VERIFIED_ALLOWED" ? card.line : null;
  return { ...card, display: resolveTerm(termOf(card), resolved), line: verifiedLine };
}

export async function nextDueAt(userId: string) {
  const s = await db.vocabReviewState.findFirst({
    where: { userId, card: { course: practiceCourses(userId) } },
    orderBy: { dueAt: "asc" },
    select: { dueAt: true },
  });
  return s?.dueAt ?? null;
}

export async function gradeCard(userId: string, cardId: string, grade: Grade, timeZone?: string) {
  const card = await db.vocabCard.findFirst({ where: { id: cardId, course: practiceCourses(userId) }, select: { id: true } });
  if (!card) throw new ProgressError("Card not available");
  const existing = await db.vocabReviewState.findUnique({ where: { userId_cardId: { userId, cardId } } });
  const next = review(existing ?? NEW_CARD, grade, new Date());
  await db.vocabReviewState.upsert({
    where: { userId_cardId: { userId, cardId } },
    update: next,
    create: { userId, cardId, ...next },
  });
  await touchActivity(userId, timeZone);
  return next;
}
