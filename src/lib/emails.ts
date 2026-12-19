import { DEFAULT_LOCALE, format, getMessages, type Locale } from "@/i18n";

/**
 * Sign-in email in the person's language. Non-English emails repeat the message in English
 * underneath, in case the language was guessed wrongly (e.g. a shared or borrowed device).
 * The link appears once, at the top, so it is the first thing people (and mail previews) see.
 */
export function magicLinkEmail(locale: Locale, url: string, minutes: number) {
  const lines = (l: Locale) => {
    const t = getMessages(l);
    return [format(t.email.signInBody, { app: t.app.name, minutes }), t.email.signInIgnore];
  };
  const t = getMessages(locale);
  const [body, ignore] = lines(locale);
  const parts = [body, "", url, "", ignore];
  if (locale !== DEFAULT_LOCALE) {
    const en = getMessages(DEFAULT_LOCALE);
    parts.push("", "—", en.email.signInSubject, ...lines(DEFAULT_LOCALE));
  }
  return { subject: t.email.signInSubject, text: parts.join("\n") };
}
