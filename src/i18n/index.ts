import en from "./messages/en";
import pa from "./messages/pa";

type Widen<T> = { -readonly [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof en>;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]> };
export type PartialMessages = DeepPartial<Messages>;

export const LOCALES = ["en", "pa"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/**
 * Per-locale settings. `dir` is ready for Shahmukhi (pnb, right-to-left), which can be added
 * here once its messages are translated; the layout uses logical CSS (start/end) throughout.
 */
export const LOCALE_META: Record<Locale, { label: string; dir: "ltr" | "rtl"; htmlLang: string }> = {
  en: { label: "English", dir: "ltr", htmlLang: "en" },
  pa: { label: "ਪੰਜਾਬੀ", dir: "ltr", htmlLang: "pa" },
};

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** Fills any string missing from a translation with the English one, so a partial translation never breaks a page. */
function withFallback<T>(base: T, over: unknown): T {
  if (typeof base === "string") return (typeof over === "string" && over.trim() ? over : base) as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(base as Record<string, unknown>)) {
    out[k] = withFallback(v, (over as Record<string, unknown> | undefined)?.[k]);
  }
  return out as T;
}

const catalogs: Record<Locale, Messages> = { en, pa: withFallback<Messages>(en, pa) };

export function getMessages(locale: string | undefined): Messages {
  return catalogs[isLocale(locale) ? locale : DEFAULT_LOCALE];
}

/** Replaces {placeholders} in a message. */
export function format(message: string, values: Record<string, string | number>): string {
  return message.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
}

/** Picks a supported locale from an Accept-Language header (only "pa*" maps to Punjabi). */
export function negotiateLocale(header: string | null): Locale {
  if (!header) return DEFAULT_LOCALE;
  const prefs = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? "1");
      return { tag, q: Number.isFinite(q) ? q : 0 };
    })
    .filter((p) => p.tag && p.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of prefs) {
    const base = tag.split("-")[0];
    if (base === "pa") {
      // Shahmukhi (pa-Arab, and pa-PK where it is the usual script) is not translated yet:
      // skip it rather than show Gurmukhi to someone who may not read it.
      if (tag.includes("arab") || tag.endsWith("-pk")) continue;
      return "pa";
    }
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

export const LOCALE_COOKIE = "lang";

/** The `lang` cookie's value from a raw Cookie header, if it names a supported locale. */
export function localeFromCookieHeader(cookie: string | null | undefined): Locale | null {
  const match = cookie?.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]*)`));
  if (!match) return null;
  try {
    const value = decodeURIComponent(match[1]);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Language for something outside a page (an email, a server action): the choice made on
 * this device, then the one saved on the account, then the browser's language.
 */
export function chooseLocale(opts: { cookie?: string | null; stored?: string | null; acceptLanguage?: string | null }): Locale {
  return localeFromCookieHeader(opts.cookie) ?? (isLocale(opts.stored) ? opts.stored : null) ?? negotiateLocale(opts.acceptLanguage ?? null);
}

/** BCP-47 tag for dates and numbers. "pa-IN" gives Gurmukhi month names. */
export const dateLocale = (locale: string) => (locale === "pa" ? "pa-IN" : "en-GB");
