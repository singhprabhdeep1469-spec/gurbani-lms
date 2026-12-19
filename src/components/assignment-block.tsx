import Link from "next/link";
import { sendReflection } from "@/app/actions/learning";
import { btnPrimary, inputCls } from "@/components/forms";
import { TimeZoneInput } from "@/components/time-zone-input";
import { format, type Messages } from "@/i18n";
import { latestSubmission, MAX_REFLECTION_CHARS } from "@/server/submissions";
import { getCurrentUser } from "@/server/session";

/** Private reflection between learner and teacher. Render inside <Suspense>. */
export async function ReflectionArea({ blockId, t }: { blockId: string; t: Messages }) {
  const user = await getCurrentUser();
  if (!user) return <p className="text-sm text-muted"><Link href="/sign-in" className="underline">{t.assignment.signIn}</Link></p>;
  const latest = await latestSubmission(user.id, blockId);
  const form = (
    <form action={sendReflection} className="space-y-2">
      <input type="hidden" name="blockId" value={blockId} />
      <TimeZoneInput />
      <label htmlFor={`refl-${blockId}`} className="block font-medium">{latest ? t.assignment.again : t.assignment.yourReflection}</label>
      <textarea id={`refl-${blockId}`} name="text" rows={6} maxLength={MAX_REFLECTION_CHARS} required className={inputCls} aria-describedby={`refl-help-${blockId}`} />
      <p id={`refl-help-${blockId}`} className="text-sm text-muted">{t.assignment.privateNote}</p>
      <button className={btnPrimary}>{t.assignment.submit}</button>
    </form>
  );
  if (!latest) return form;
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-md border border-border bg-surface p-4" data-testid="reflection">
        <p className="whitespace-pre-line">{latest.text}</p>
        <p className="text-sm text-muted">{format(t.assignment.sent, { date: latest.createdAt.toISOString().slice(0, 10) })}</p>
        {latest.feedback && (
          <div className="border-t border-border pt-2" data-testid="feedback">
            <p className="font-medium">{t.assignment.feedback}</p>
            <p className="whitespace-pre-line">{latest.feedback}</p>
          </div>
        )}
      </div>
      <details>
        <summary className="cursor-pointer">{t.assignment.again}</summary>
        <div className="mt-2">{form}</div>
      </details>
    </div>
  );
}
