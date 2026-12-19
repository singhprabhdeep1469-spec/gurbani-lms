import "server-only";
import { after } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@/i18n";
import { ownerNoticeEmail, type OwnerNotice } from "@/lib/emails";
import { pickText } from "@/lib/localized";
import { siteUrl } from "./certificates";
import { db } from "./db";
import { sendMail } from "./mail";

/**
 * Emails a course's owner, in their saved language, after the response has been sent, so a
 * mail outage can never break a review or take-down. Nothing is sent for courses with no
 * owner (a deleted teacher) or when the owner did it themselves. Best effort: failures are
 * logged, not retried.
 */
export function notifyCourseOwner(kind: OwnerNotice, courseId: string, actorId: string, message?: string | null) {
  after(async () => {
    try {
      const course = await db.course.findUnique({
        where: { id: courseId },
        select: { title: true, owner: { select: { id: true, email: true, locale: true } } },
      });
      const owner = course?.owner;
      if (!owner || owner.id === actorId) return;
      const locale = isLocale(owner.locale) ? owner.locale : DEFAULT_LOCALE;
      const mail = ownerNoticeEmail(kind, locale, {
        courseTitle: (l) => pickText(course.title, l).text,
        url: `${siteUrl()}/teach/courses/${courseId}`,
        message,
      });
      await sendMail({ to: owner.email, ...mail });
    } catch (e) {
      console.error(`[notify] owner email "${kind}" for course ${courseId} failed`, e);
    }
  });
}
