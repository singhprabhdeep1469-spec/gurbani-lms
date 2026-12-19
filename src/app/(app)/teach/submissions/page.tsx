import type { Metadata } from "next";
import { btnPrimary, Flash, inputCls } from "@/components/forms";
import { format, getMessages } from "@/i18n";
import { pickText } from "@/lib/localized";
import { requirePermission } from "@/server/session";
import { submissionQueue } from "@/server/submissions";
import { sendFeedback } from "../actions";

export const metadata: Metadata = { title: "Reflections" };

export default async function SubmissionsPage({ searchParams }: PageProps<"/teach/submissions">) {
  const user = await requirePermission("submission.review");
  const t = getMessages(user.locale);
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
                {pickText(s.block.lesson.module.course.title, user.locale).text} · {pickText(s.block.lesson.title, user.locale).text}
              </p>
              <p className="font-medium">{pickText((s.block.data as { prompt?: unknown }).prompt, user.locale).text}</p>
              <p className="text-sm">{format(t.submissions.from, { name: s.user.name || "—" })}</p>
              <blockquote className="whitespace-pre-line border-l-4 border-border pl-3">{s.text}</blockquote>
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
