/**
 * Spaced repetition (a simplified SM-2, as used by many flashcard apps).
 * Grades: AGAIN (forgot), HARD, GOOD, EASY. Pure functions only.
 */
export type Grade = "AGAIN" | "HARD" | "GOOD" | "EASY";
export const GRADES: readonly Grade[] = ["AGAIN", "HARD", "GOOD", "EASY"];

export interface SrsState {
  ease: number; // ≥ 1.3
  intervalDays: number;
  repetitions: number;
  dueAt: Date;
}

export const NEW_CARD: Omit<SrsState, "dueAt"> = { ease: 2.5, intervalDays: 0, repetitions: 0 };
/** Gentle pace: at most this many new words a day. */
export const NEW_CARDS_PER_DAY = 10;

const DAY = 86_400_000;
const MIN_EASE = 1.3;

export function review(state: Omit<SrsState, "dueAt">, grade: Grade, now: Date): SrsState {
  const { repetitions } = state;
  let { ease, intervalDays } = state;
  if (grade === "AGAIN") {
    return { ease: Math.max(MIN_EASE, ease - 0.2), intervalDays: 0, repetitions: 0, dueAt: new Date(now.getTime() + 10 * 60_000) };
  }
  if (grade === "HARD") {
    intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(MIN_EASE, ease - 0.15);
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 3;
    else intervalDays = Math.round(intervalDays * ease);
    if (grade === "EASY") {
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * 1.3));
      ease += 0.15;
    }
  }
  intervalDays = Math.min(intervalDays, 365);
  return { ease, intervalDays, repetitions: repetitions + 1, dueAt: new Date(now.getTime() + intervalDays * DAY) };
}

/** Text for the learner, e.g. "in 3 days". */
export function intervalLabel(days: number): string {
  if (days <= 0) return "in a few minutes";
  if (days === 1) return "tomorrow";
  if (days < 30) return `in ${days} days`;
  const months = Math.round(days / 30);
  return months <= 1 ? "in about a month" : `in about ${months} months`;
}
