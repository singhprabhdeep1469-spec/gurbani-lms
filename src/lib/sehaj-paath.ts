/** Sri Guru Granth Sahib Ji has 1430 Angs (pages) in the standard bir. */
export const TOTAL_ANGS = 1430;

export function isValidAng(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= TOTAL_ANGS;
}

/**
 * Parses "12", "12-15" or "12 to 15" into a list of Angs. Returns null for invalid
 * input. Ranges are capped at 100 Angs per entry to catch typos.
 */
export function parseAngRange(input: string): number[] | null {
  const m = input.trim().match(/^(\d{1,4})(?:\s*(?:-|–|to)\s*(\d{1,4}))?$/i);
  if (!m) return null;
  const from = Number(m[1]);
  const to = m[2] ? Number(m[2]) : from;
  if (!isValidAng(from) || !isValidAng(to) || to < from || to - from >= 100) return null;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** [1,2,3,7,9,10] → [[1,3],[7,7],[9,10]] — for compact, screen-reader friendly display. */
export function compressRanges(angs: Iterable<number>): [number, number][] {
  const sorted = [...new Set(angs)].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (const a of sorted) {
    const last = out[out.length - 1];
    if (last && a === last[1] + 1) last[1] = a;
    else out.push([a, a]);
  }
  return out;
}

/** First Ang not yet read (null when the paath is complete). */
export function nextUnreadAng(read: ReadonlySet<number>): number | null {
  for (let a = 1; a <= TOTAL_ANGS; a++) if (!read.has(a)) return a;
  return null;
}

/** Angs per day needed to finish by `targetDay` (inclusive of today). Null if no target or past. */
export function angsPerDayNeeded(readCount: number, today: string, targetDay: string | null): number | null {
  if (!targetDay) return null;
  const days = Math.floor((Date.parse(`${targetDay}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) + 1;
  if (days <= 0) return null;
  return Math.ceil((TOTAL_ANGS - readCount) / days);
}
