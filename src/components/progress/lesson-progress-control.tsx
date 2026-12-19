import Link from "next/link";
import { markLessonComplete, markLessonIncomplete } from "@/app/actions/progress";
import { btnPrimary, btnSecondary } from "@/components/forms";
import { TimeZoneInput } from "@/components/time-zone-input";
import { getMessages } from "@/i18n";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/session";

/** Per-learner part of a (cached) lesson page. Render inside <Suspense>. */
export async function LessonProgressControl({ lessonId, returnTo }: { lessonId: string; returnTo: string }) {
  const user = await getCurrentUser();
  const t = getMessages(user?.locale ?? "en");
  if (!user) {
    return (
      <Link href={`/sign-in?next=${encodeURIComponent(returnTo)}`} className="underline">
        {t.progress.signInToTrack}
      </Link>
    );
  }
  const progress = await db.lessonProgress.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    select: { completedAt: true },
  });
  if (progress?.completedAt) {
    return (
      <form action={markLessonIncomplete} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="lessonId" value={lessonId} />
        <p role="status" className="font-medium" data-testid="lesson-complete">✓ {t.progress.completedLesson}</p>
        <button className={btnSecondary}>{t.progress.markIncomplete}</button>
      </form>
    );
  }
  return (
    <form action={markLessonComplete}>
      <input type="hidden" name="lessonId" value={lessonId} />
      <TimeZoneInput />
      <button className={btnPrimary}>{t.progress.markComplete}</button>
    </form>
  );
}
