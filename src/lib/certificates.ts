/**
 * Certificate rules. Pure functions only.
 * A certificate records completion of a learning course on this platform. It is not a
 * religious qualification, and it carries no Gurbani (it may be printed and discarded).
 */

/** A quiz counts as passed at this best score. */
export const PASS_MARK = 0.7;

export interface EligibilityInput {
  lessonIds: readonly string[];
  completed: ReadonlySet<string>;
  quizzes: readonly { blockId: string; lessonId: string; best: number | null }[];
}

export function eligibility({ lessonIds, completed, quizzes }: EligibilityInput) {
  const missingLessons = lessonIds.filter((id) => !completed.has(id));
  const quizzesBelow = quizzes.filter((q) => q.best === null || q.best < PASS_MARK);
  return {
    eligible: lessonIds.length > 0 && missingLessons.length === 0 && quizzesBelow.length === 0,
    missingLessons,
    quizzesBelow,
  };
}

/** No 0/O/1/I/L/U to avoid misreading when typed from paper. 30 symbols. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const GROUPS = 3;
const GROUP_LEN = 4;

/** Unguessable public code, e.g. "7KQ2-M9XA-T3VD" (~58 bits). */
export function generateVerificationCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const chars: string[] = [];
  while (chars.length < GROUPS * GROUP_LEN) {
    for (const b of random(16)) {
      if (b < 240 && chars.length < GROUPS * GROUP_LEN) chars.push(ALPHABET[b % 30]); // reject to avoid bias
    }
  }
  return Array.from({ length: GROUPS }, (_, g) => chars.slice(g * GROUP_LEN, (g + 1) * GROUP_LEN).join("")).join("-");
}

/** Accepts codes typed with spaces, lowercase or missing dashes. Null if not a valid shape. */
export function normalizeCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[\s-]/g, "");
  if (raw.length !== GROUPS * GROUP_LEN || [...raw].some((c) => !ALPHABET.includes(c))) return null;
  return raw.match(new RegExp(`.{${GROUP_LEN}}`, "g"))!.join("-");
}

/** Letters (any script), combining marks, spaces and . ' ’ - only; 2–80 characters. */
export function validateCertificateName(input: string): { ok: true; name: string } | { ok: false } {
  const name = input.normalize("NFC").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 80) return { ok: false };
  if (!/^[\p{L}\p{M} .'’-]+$/u.test(name)) return { ok: false };
  return { ok: true, name };
}

/**
 * Can this text be drawn correctly by a PDF library that does no text shaping?
 * True only for scripts that need no shaping (Latin, Greek, Cyrillic) and characters the
 * font has. Gurmukhi, Devanagari and Shahmukhi need shaping, so they are shown on the
 * HTML certificate instead — never drawn malformed.
 */
export function pdfCanRender(text: string, fontHasCodePoint: (cp: number) => boolean): boolean {
  if (!/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{M}\p{N}\p{P}\p{Zs}]*$/u.test(text)) return false;
  return [...text].every((ch) => fontHasCodePoint(ch.codePointAt(0)!));
}
