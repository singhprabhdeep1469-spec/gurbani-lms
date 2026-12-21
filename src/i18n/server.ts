import "server-only";
import { lang } from "next/root-params";
import { DEFAULT_LOCALE, getMessages, isLocale, type Locale } from "./index";

/**
 * The interface language for this request. URLs are not prefixed: the proxy rewrites
 * /courses to /pa/courses (from the language cookie), and this reads that root segment.
 */
export async function uiLocale(): Promise<Locale> {
  const l = await lang();
  return isLocale(l) ? l : DEFAULT_LOCALE;
}

export async function getT() {
  return getMessages(await uiLocale());
}
