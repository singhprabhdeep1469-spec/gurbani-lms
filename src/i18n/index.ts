import en from "./messages/en";

type Widen<T> = { -readonly [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof en>;

export const LOCALES = ["en"] as const; // "pa" is added in the i18n increment
export type Locale = (typeof LOCALES)[number];

const catalogs: Record<Locale, Messages> = { en };

export function getMessages(locale: string | undefined): Messages {
  return catalogs[(LOCALES as readonly string[]).includes(locale ?? "") ? (locale as Locale) : "en"];
}

/** Replaces {placeholders} in a message. */
export function format(message: string, values: Record<string, string | number>): string {
  return message.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
}
