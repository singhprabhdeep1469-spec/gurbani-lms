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

export type OwnerNotice = "approved" | "changes" | "takenDown" | "restored";

const SUBJECT = { approved: "approvedSubject", changes: "changesSubject", takenDown: "takenDownSubject", restored: "restoredSubject" } as const;
const BODY = { approved: "approvedBody", changes: "changesBody", takenDown: "takenDownBody", restored: "restoredBody" } as const;

/**
 * Tells a course owner what a reviewer or platform admin did to their course.
 * `courseTitle` gives the title per content language; `message` is the reviewer's notes or
 * the admin's message to the owner, shown once, exactly as written. The private take-down
 * reason is never passed here.
 */
export function ownerNoticeEmail(
  kind: OwnerNotice,
  locale: Locale,
  opts: { courseTitle: (l: Locale) => string; url: string; message?: string | null },
) {
  const t = getMessages(locale);
  const subject = (l: Locale) => format(getMessages(l).email[SUBJECT[kind]], { course: opts.courseTitle(l) });
  const body = (l: Locale) => {
    const m = getMessages(l);
    return format(m.email[BODY[kind]], { course: opts.courseTitle(l), app: m.app.name });
  };
  const message = opts.message?.trim();
  const parts = [body(locale), ""];
  if (kind === "changes" || kind === "approved") {
    if (message) parts.push(t.email.reviewerNotes, message, "");
  } else if (kind === "takenDown") {
    parts.push(...(message ? [t.email.adminMessage, message] : [t.email.noMessage]), "");
  }
  parts.push(t.email.openCourse, opts.url, "", format(t.email.footer, { app: t.app.name }));
  if (locale !== DEFAULT_LOCALE) parts.push("", "—", subject(DEFAULT_LOCALE), body(DEFAULT_LOCALE));
  return { subject: subject(locale), text: parts.join("\n") };
}
