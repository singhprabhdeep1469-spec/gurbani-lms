import type { Metadata } from "next";
import { btnPrimary, Flash, inputCls } from "@/components/forms";
import { format, type Messages } from "@/i18n";
import { ReferencePlayer } from "@/components/recitation/recitation-practice";
import { pickText } from "@/lib/localized";
import { requirePermission } from "@/server/session";
import { submissionQueue } from "@/server/submissions";
import { sendFeedback } from "../actions";
import { getT, uiLocale } from "@/i18n/server";

export const metadata: Metadata = { title: "Learner work" };

export default async function SubmissionsPage({ searchParams }: PageProps<"/[lang]/teach/submissions">) {
  const user = await requirePermission("submission.review");
  const t = await getT();
  const locale = await uiLocale();
  const { msg, detail } = await searchParams;
  const subs = await submissionQueue(user);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">{t.submissions.title}</h1>
      <Flash msg={msg} detail={detail} t={t} />
      {subs.length === 0 ? <p className="text-muted">{t.submissions.none}</p> : (
        <ul className="space-y-6">
          {subs.map((s) => (
            <li key={s.id} className="space-y-3 rounded-md border border-border bg-surface p-4" data-testid="submission">
              <p className="text-sm text-muted">
                {pickText(s.block.lesson.module.course.title, locale).text} · {pickText(s.block.lesson.title, locale).text}
              </p>
              {s.kind === "RECITATION" ? (
                <RecitationSubmission data={s.block.data as Record<string, unknown>} audioId={s.audioId} locale={locale} t={t} />
              ) : (
                <p className="font-medium">{pickText((s.block.data as { prompt?: unknown }).prompt, locale).text}</p>
              )}
              <p className="text-sm">{format(t.submissions.from, { name: s.user.name || "—" })}</p>
              {s.text && <blockquote className="whitespace-pre-line border-s-4 border-border ps-3">{s.text}</blockquote>}
              <form action={sendFeedback} className="space-y-2">
                <input type="hidden" name="submissionId" value={s.id} />
                <label htmlFor={`fb-${s.id}`} className="block text-sm font-medium">{t.submissions.feedback}</label>
                <textarea id={`fb-${s.id}`} name="feedback" rows={3} required className={inputCls} />
                <button className={btnPrimary}>{t.submissions.send}</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function RecitationSubmission({ data, audioId, locale, t }: { data: Record<string, unknown>; audioId: string | null; locale: string; t: Messages }) {
  return (
    <div className="space-y-3" data-testid="recitation-submission">
      <p className="font-medium">{t.blockTypes.RECITATION}: {pickText(data.title, locale).text}</p>
      {typeof data.practiceText === "string" && <p lang="pa" className="whitespace-pre-line text-2xl">{data.practiceText}</p>}
      {Array.isArray(data.lineIds) && <p className="font-mono text-sm text-muted">{(data.lineIds as string[]).join(", ")}</p>}
      {typeof data.referenceAudioId === "string" && (
        <ReferencePlayer src={`/api/audio/${data.referenceAudioId}`} reciter={String(data.reciter ?? "")} t={t.recitation} />
      )}
      {audioId && (
        <div>
          <p className="font-medium">{t.submissions.recording}</p>
          <audio controls preload="none" src={`/api/audio/${audioId}`} className="w-full" />
        </div>
      )}
    </div>
  );
}
