import Link from "next/link";
import { getT } from "@/i18n/server";
import { markLessonComplete, markLessonIncomplete } from "@/app/actions/progress";
import { btnPrimary, btnSecondary } from "@/components/forms";
import { OfflineProgressForm } from "@/components/offline/offline-progress-form";
import { TimeZoneInput } from "@/components/time-zone-input";
import { db } from "@/server/db";
import { getCurrentUser, offlineOwnerKey } from "@/server/session";

/** Per-learner part of a (cached) lesson page. Render inside <Suspense>. */
export async function LessonProgressControl({ lessonId, returnTo }: { lessonId: string; returnTo: string }) {
  const user = await getCurrentUser();
  const t = await getT();
  if (!user) {
    return (
      <Link href={`/sign-in?next=${encodeURIComponent(returnTo)}`} className="underline">
        {t.progress.signInToTrack}
      </Link>
    );
  }
  const owner = offlineOwnerKey(user.id);
  const progress = await db.lessonProgress.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    select: { completedAt: true },
  });
  const doneView = <p role="status" className="font-medium" data-testid="lesson-complete">✓ {t.progress.completedLesson}</p>;
  if (progress?.completedAt) {
    return (
      <OfflineProgressForm action={markLessonIncomplete} type="lesson.uncomplete" lessonId={lessonId} owner={owner} queuedLabel={t.offline.queued} queuedView={null}>
        <input type="hidden" name="lessonId" value={lessonId} />
        {doneView}
        <button className={btnSecondary}>{t.progress.markIncomplete}</button>
      </OfflineProgressForm>
    );
  }
  return (
    <div className="space-y-2">
      <OfflineProgressForm action={markLessonComplete} type="lesson.complete" lessonId={lessonId} owner={owner} queuedLabel={t.offline.queued} queuedView={doneView}>
        <input type="hidden" name="lessonId" value={lessonId} />
        <TimeZoneInput />
        <button className={btnPrimary}>{t.progress.markComplete}</button>
      </OfflineProgressForm>
      <p className="text-sm text-muted">{t.progress.teacherSees}</p>
    </div>
  );
}
