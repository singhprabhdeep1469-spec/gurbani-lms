import { z } from "zod";

/**
 * Teaching text in several UI languages: { en: "...", pa: "..." }.
 * Never used for Gurbani — scripture is referenced by line id only.
 */
export const SUPPORTED_CONTENT_LOCALES = ["en", "pa"] as const;
export type ContentLocale = (typeof SUPPORTED_CONTENT_LOCALES)[number];

export const localizedTextSchema = z
  .object({ en: z.string().trim().max(20_000).optional(), pa: z.string().trim().max(20_000).optional() })
  .transform((v) => Object.fromEntries(Object.entries(v).filter(([, s]) => s)) as LocalizedText);

/** English is required so reviewers always have a common language. */
export const requiredLocalizedTextSchema = localizedTextSchema.refine((v) => !!v.en, {
  message: "English text is required",
});

export type LocalizedText = Partial<Record<ContentLocale, string>>;

/** Pick the best text for a reader: their locale, then English, then anything. */
export function pickText(value: unknown, locale: string): { text: string; lang: string } {
  const v = (value ?? {}) as Record<string, string | undefined>;
  if (v[locale]) return { text: v[locale]!, lang: locale };
  if (v.en) return { text: v.en, lang: "en" };
  const first = Object.entries(v).find(([, s]) => s);
  return first ? { text: first[1]!, lang: first[0] } : { text: "", lang: locale };
}

/** Read `${prefix}_en`, `${prefix}_pa` fields from a form into a LocalizedText object. */
export function localizedFromForm(form: FormData, prefix: string): { en?: string; pa?: string } {
  return Object.fromEntries(
    SUPPORTED_CONTENT_LOCALES.map((l) => [l, String(form.get(`${prefix}_${l}`) ?? "")]),
  );
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  );
}
