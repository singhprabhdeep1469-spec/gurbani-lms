/**
 * Progress maths. Pure functions, no framework or database.
 * Days are local calendar dates "YYYY-MM-DD" in the learner's own timezone, so a
 * lesson at 11pm in Vancouver counts for that day, not tomorrow (UTC).
 */

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Local calendar date for `at` in `timeZone` (falls back to UTC for unknown zones). */
export function localDay(at: Date, timeZone: string | null | undefined): string {
  const tz = timeZone && isValidTimeZone(timeZone) ? timeZone : "UTC";
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Consecutive days studied, ending today — or yesterday, so a streak is not "lost"
 * before the learner has had a chance to study today. Private to the learner.
 */
export function currentStreak(days: readonly string[], today: string): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** How many distinct days the learner studied in the `window` days ending today. */
export function daysStudiedInWindow(days: readonly string[], today: string, window = 30): number {
  const from = addDays(today, -(window - 1));
  return new Set(days.filter((d) => d >= from && d <= today)).size;
}

export interface LessonRef {
  id: string;
}

/** Next lesson to study: first incomplete lesson in course order (null when all done). */
export function nextLesson<T extends LessonRef>(lessons: readonly T[], completed: ReadonlySet<string>): T | null {
  return lessons.find((l) => !completed.has(l.id)) ?? null;
}

export function percent(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}
