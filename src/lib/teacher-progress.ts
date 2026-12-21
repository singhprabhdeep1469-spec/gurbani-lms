/**
 * Course progress for the course's teacher. Deliberately limited to this one course:
 * lesson ticks, best quiz scores and certificates. No streaks, Sehaj Paath, practice or
 * other courses. Learners are listed by name, never ranked by progress.
 */

/** "singh.p@example.com" → "s•••@example.com": enough to tell people apart, not to contact them. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  return `${email[0]}•••${email.slice(at)}`;
}

export const learnerLabel = (u: { name: string | null; email: string }) => u.name?.trim() || maskEmail(u.email);

export type LearnerInput = {
  id: string;
  name: string | null;
  email: string;
  enrolledAt: Date;
  completed: { lessonId: string; at: Date }[];
  quizBest: Map<string, number>; // blockId → best score 0..1
  hasCertificate: boolean;
};

export function summariseCourseProgress(
  lessons: { id: string }[],
  quizzes: { blockId: string; lessonId: string }[],
  learners: LearnerInput[],
) {
  const lessonIds = new Set(lessons.map((l) => l.id));
  const rows = learners
    .map((l) => {
      const done = l.completed.filter((c) => lessonIds.has(c.lessonId));
      const last = done.reduce<Date | null>((m, c) => (!m || c.at > m ? c.at : m), null);
      return {
        id: l.id,
        label: learnerLabel(l),
        enrolledAt: l.enrolledAt,
        doneIds: new Set(done.map((c) => c.lessonId)),
        done: done.length,
        lastCompletedAt: last,
        quizBest: quizzes.map((q) => l.quizBest.get(q.blockId) ?? null),
        hasCertificate: l.hasCertificate,
      };
    })
    // Alphabetical, never by progress: this is not a leaderboard.
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));

  const perLesson = lessons.map((l) => ({ lessonId: l.id, completed: rows.filter((r) => r.doneIds.has(l.id)).length }));
  const perQuiz = quizzes.map((q, i) => {
    const scores = rows.map((r) => r.quizBest[i]).filter((s): s is number => s !== null);
    return { ...q, attempted: scores.length, averageBest: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null };
  });
  const finished = rows.filter((r) => lessons.length > 0 && r.done === lessons.length).length;
  return { rows, perLesson, perQuiz, enrolled: rows.length, finished };
}
