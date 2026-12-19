import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate } from "@/components/certificates/certificate-card";
import { format } from "@/i18n";
import { getT, uiLocale } from "@/i18n/server";
import { pickText } from "@/lib/localized";
import { requirePermission } from "@/server/session";
import { courseProgressForTeacher } from "@/server/teacher-progress";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).teachProgress.title };
}

const pct = (v: number | null) => (v === null ? null : `${Math.round(v * 100)}%`);
const th = "border-b border-border px-3 py-2 text-start font-medium";
const td = "border-b border-border px-3 py-2";

export default async function CourseLearnersPage({ params }: PageProps<"/[lang]/teach/courses/[id]/learners">) {
  const user = await requirePermission("course.create");
  const t = await getT();
  const tp = t.teachProgress;
  const locale = await uiLocale();
  const { id } = await params;
  const data = await courseProgressForTeacher(user, id);
  if (!data) notFound();
  const lessonTitle = new Map(data.lessons.map((l) => [l.id, pickText(l.title, locale).text]));
  const quizTitle = (q: (typeof data.quizzes)[number]) =>
    `${lessonTitle.get(q.lessonId)} — ${pickText((q.data as { title?: unknown }).title, locale).text || tp.quiz}`;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-muted"><Link href={`/teach/courses/${id}`} className="underline">{pickText(data.course.title, locale).text}</Link></p>
        <h1 className="text-3xl font-semibold">{tp.title}</h1>
        <p className="mt-2 max-w-2xl text-muted">{tp.intro}</p>
      </div>

      {data.enrolled === 0 ? (
        <p className="text-muted">{tp.none}</p>
      ) : (
        <>
          <p className="text-lg" data-testid="progress-summary">{format(tp.summary, { n: data.enrolled, done: data.finished })}</p>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm" data-testid="by-lesson">
              <caption className="mb-2 text-start text-lg font-medium">{tp.byLesson}</caption>
              <thead><tr><th scope="col" className={th}>{tp.lesson}</th><th scope="col" className={th}>{tp.completedBy}</th></tr></thead>
              <tbody>
                {data.perLesson.map((l, i) => (
                  <tr key={l.lessonId}>
                    <th scope="row" className={`${td} text-start font-normal`}>{i + 1}. {lessonTitle.get(l.lessonId)}</th>
                    <td className={td}>{format(tp.ofN, { n: l.completed, total: data.enrolled })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.perQuiz.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm" data-testid="by-quiz">
                <caption className="mb-2 text-start text-lg font-medium">{tp.quizzes}</caption>
                <thead><tr><th scope="col" className={th}>{tp.quiz}</th><th scope="col" className={th}>{tp.attempted}</th><th scope="col" className={th}>{tp.averageBest}</th></tr></thead>
                <tbody>
                  {data.perQuiz.map((q, i) => (
                    <tr key={q.blockId}>
                      <th scope="row" className={`${td} text-start font-normal`}>{quizTitle(data.quizzes[i])}</th>
                      <td className={td}>{format(tp.ofN, { n: q.attempted, total: data.enrolled })}</td>
                      <td className={td}>{pct(q.averageBest) ?? tp.never}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm" data-testid="by-learner">
              <caption className="mb-2 text-start text-lg font-medium">{tp.learners}</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>{tp.learner}</th>
                  <th scope="col" className={th}>{tp.lessonsDone}</th>
                  <th scope="col" className={th}>{tp.lastCompleted}</th>
                  {data.quizzes.map((q) => <th key={q.blockId} scope="col" className={th}>{quizTitle(q)}</th>)}
                  <th scope="col" className={th}>{tp.certificate}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id} data-testid="learner-row">
                    <th scope="row" className={`${td} text-start font-normal`}>{r.label}</th>
                    <td className={td}>{format(tp.ofN, { n: r.done, total: data.lessons.length })}</td>
                    <td className={td}>{r.lastCompletedAt ? formatDate(r.lastCompletedAt, locale) : tp.never}</td>
                    {r.quizBest.map((s, i) => <td key={data.quizzes[i].blockId} className={td}>{pct(s) ?? tp.never}</td>)}
                    <td className={td}>{r.hasCertificate ? tp.yes : tp.never}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
