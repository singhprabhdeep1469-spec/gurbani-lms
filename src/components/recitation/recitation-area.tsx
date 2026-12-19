import { deleteRecitation } from "@/app/actions/learning";
import { btnSecondary } from "@/components/forms";
import { format, type Messages } from "@/i18n";
import { hasVoiceConsent, latestRecitation } from "@/server/audio";
import { getCurrentUser } from "@/server/session";
import { RecitationPractice } from "./recitation-practice";

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Learner side of a recitation block: their last sent take + feedback, and the recorder. Render inside <Suspense>. */
export async function RecitationArea({
  blockId, referenceSrc, reciter, t,
}: { blockId: string; referenceSrc?: string; reciter?: string; t: Messages }) {
  const user = await getCurrentUser();
  const signedIn = !!user && !user.needsOnboarding;
  const [latest, consent] = signedIn ? await Promise.all([latestRecitation(user.id, blockId), hasVoiceConsent(user.id)]) : [null, false];
  const tr = t.recitation;
  return (
    <div className="space-y-4">
      {latest && (
        <div className="space-y-2 rounded-md border border-border bg-surface p-4" data-testid="sent-recitation">
          <p>{format(tr.sent, { date: day(latest.createdAt) })}</p>
          {latest.audio && <audio controls preload="none" src={`/api/audio/${latest.audio.id}`} className="w-full" />}
          {latest.feedback ? (
            <div className="border-t border-border pt-2" data-testid="recitation-feedback">
              <p className="font-medium">{tr.feedback}</p>
              <p className="whitespace-pre-line">{latest.feedback}</p>
            </div>
          ) : (
            <p className="text-sm text-muted">{tr.waiting}</p>
          )}
          {latest.audio?.expiresAt && <p className="text-sm text-muted">{format(tr.expires, { date: day(latest.audio.expiresAt) })}</p>}
          <form action={deleteRecitation}>
            <input type="hidden" name="submissionId" value={latest.id} />
            <button className={btnSecondary}>{tr.deleteMine}</button>
          </form>
        </div>
      )}
      <RecitationPractice blockId={blockId} referenceSrc={referenceSrc} reciter={reciter} signedIn={signedIn} needsConsent={!consent} t={tr} />
    </div>
  );
}
