import { z } from "zod";
import type { BlockType, ContentKind } from "@/generated/prisma/enums";
import { localizedTextSchema, requiredLocalizedTextSchema } from "./localized";

/**
 * Lesson block payloads. The shape of LessonBlock.data for each BlockType is defined
 * here and nowhere else.
 */

const httpsUrl = z
  .string()
  .trim()
  .url()
  .refine((u) => u.startsWith("https://"), "Must be an https:// link");

const lineIdsSchema = z
  .array(z.string().trim().regex(/^[a-z0-9_-]+:[A-Za-z0-9_-]+$/, "Line ids look like banidb:12345"))
  .min(1);

export const blockDataSchemas = {
  TEXT: z.object({ body: requiredLocalizedTextSchema }),
  /** Refers to sourced Gurbani lines by id. Never contains the text itself. */
  SHABAD: z.object({ lineIds: lineIdsSchema.max(60) }),
  AUDIO: z.object({ url: httpsUrl, title: requiredLocalizedTextSchema, transcript: requiredLocalizedTextSchema }),
  /** WCAG: every video needs a transcript; captions file strongly recommended. */
  VIDEO: z.object({
    url: httpsUrl,
    title: requiredLocalizedTextSchema,
    transcript: requiredLocalizedTextSchema,
    captionsUrl: httpsUrl.optional(),
  }),
  /** Questions live in QuizQuestion rows; the block holds only its title. */
  QUIZ: z.object({ title: requiredLocalizedTextSchema }),
  /** A short written reflection, read privately by the course's teacher. */
  ASSIGNMENT: z.object({ prompt: requiredLocalizedTextSchema }),
  /**
   * Read-aloud practice. What to read is EITHER Gurmukhi teaching text typed by the teacher
   * (letters, words, Punjabi sentences — never Gurbani) OR sourced Gurbani lines by id, or both.
   * The optional reference recording is an uploaded AudioAsset, reviewed with the course.
   */
  RECITATION: z
    .object({
      title: requiredLocalizedTextSchema,
      instructions: localizedTextSchema.optional(),
      practiceText: z.string().trim().max(2000).optional(),
      lineIds: lineIdsSchema.max(10).optional(),
      referenceAudioId: z.string().regex(/^[a-z0-9]{20,40}$/, "Invalid recording id").optional(),
      reciter: z.string().trim().min(2).max(120).optional(),
    })
    .refine((d) => !!d.practiceText || (d.lineIds?.length ?? 0) > 0, "Add something to read: practice text or Gurbani line ids")
    .refine((d) => !d.referenceAudioId || !!d.reciter, "Name the person speaking in the reference recording"),
} as const;

export const AUTHORABLE_BLOCK_TYPES = ["TEXT", "SHABAD", "AUDIO", "VIDEO", "QUIZ", "ASSIGNMENT", "RECITATION"] as const satisfies readonly BlockType[];
export type AuthorableBlockType = (typeof AUTHORABLE_BLOCK_TYPES)[number];

export type BlockData<T extends AuthorableBlockType> = z.infer<(typeof blockDataSchemas)[T]>;

/**
 * Which content labels a block may carry. SCRIPTURE is only for sourced SHABAD blocks;
 * TRANSLATION is reserved for sourced translations shown inside the Gurbani viewer,
 * so a teacher's own rendering of a line is labelled COMMENTARY.
 */
export const ALLOWED_KINDS: Record<AuthorableBlockType, readonly ContentKind[]> = {
  TEXT: ["TEACHING", "COMMENTARY"],
  SHABAD: ["SCRIPTURE"],
  AUDIO: ["TEACHING", "COMMENTARY"],
  VIDEO: ["TEACHING", "COMMENTARY"],
  QUIZ: ["TEACHING"],
  ASSIGNMENT: ["TEACHING"],
  RECITATION: ["TEACHING"],
};

export function parseBlock(type: AuthorableBlockType, kind: ContentKind, data: unknown) {
  if (!ALLOWED_KINDS[type].includes(kind)) {
    return { ok: false as const, error: `A ${type} block cannot be labelled ${kind}` };
  }
  const parsed = blockDataSchemas[type].safeParse(data);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  return { ok: true as const, data: parsed.data };
}

/** Accepts ids separated by commas, spaces or new lines. */
export function parseLineIds(input: string): string[] {
  return input.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
}

/** Embeddable form of a video URL: privacy-enhanced YouTube, Vimeo player, or a direct file. */
export function videoEmbed(url: string): { kind: "iframe" | "file"; src: string } {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = u.searchParams.get("v");
      if (id) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` };
    }
    if (host === "youtu.be") {
      return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}` };
    }
    if (host === "vimeo.com" && /^\/\d+$/.test(u.pathname)) {
      return { kind: "iframe", src: `https://player.vimeo.com/video${u.pathname}?dnt=1` };
    }
  } catch {
    /* fall through */
  }
  return { kind: "file", src: url };
}
