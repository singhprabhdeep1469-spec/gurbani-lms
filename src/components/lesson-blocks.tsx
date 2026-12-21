import type { BlockType, ContentKind } from "@/generated/prisma/enums";
import { format, type Messages } from "@/i18n";
import { videoEmbed } from "@/lib/blocks";
import { pickText } from "@/lib/localized";
import { Suspense } from "react";
import { ClickToLoadVideo } from "@/components/offline/click-to-load-video";
import { getLinesForDisplay, type DisplayLine } from "@/server/gurbani";
import { getQuizzesForDisplay } from "@/server/quiz";
import { ReflectionArea } from "./assignment-block";
import { RecitationArea } from "./recitation/recitation-area";
import { ReferencePlayer } from "./recitation/recitation-practice";
import { ContentKindBadge } from "./content-kind-badge";
import { QuizAnswerKey } from "./quiz-answer-key";
import { QuizForm, QuizResult } from "./quiz-block";

export interface RenderableBlock {
  id: string;
  type: BlockType;
  contentKind: ContentKind;
  data: unknown;
}

function Paragraphs({ text, lang }: { text: string; lang: string }) {
  // Plain text only (no HTML/markdown yet) — safe by construction.
  return (
    <div lang={lang} className="space-y-3">
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">{p}</p>
      ))}
    </div>
  );
}

function Transcript({ value, locale, t }: { value: unknown; locale: string; t: Messages }) {
  const { text, lang } = pickText(value, locale);
  return (
    <details className="mt-2">
      <summary className="cursor-pointer">{t.learn.transcript}</summary>
      <div className="mt-2"><Paragraphs text={text} lang={lang} /></div>
    </details>
  );
}

function ShabadLines({ lineIds, lines, t }: { lineIds: string[]; lines: Map<string, DisplayLine>; t: Messages }) {
  const found = lineIds.map((id) => lines.get(id)).filter((l): l is DisplayLine => !!l);
  if (found.length === 0) return <p className="text-muted">{t.learn.lineMissing}</p>;
  // Full layered viewer (toggles, pad-arth, audio) arrives in the Gurbani viewer increment.
  return (
    <div className="space-y-4">
      {found.map((line) => (
        <figure key={line.id} className="space-y-1">
          <blockquote lang="pa" className="text-2xl leading-relaxed" style={{ fontFamily: "var(--font-gurmukhi)" }}>
            {line.gurmukhi}
          </blockquote>
          {line.transliterations.map((tr, i) => (
            <p key={i} className="text-muted italic">{tr.text}</p>
          ))}
          {line.translations.map((tr, i) => (
            <p key={i} lang={tr.language}>
              <span className="sr-only">{t.kinds.TRANSLATION}: </span>
              {tr.text} <span className="text-sm text-muted">— {tr.source.author ?? tr.source.provider}</span>
            </p>
          ))}
          <figcaption className="text-sm text-muted">
            {format(t.learn.ang, { ang: line.ang })} · {format(t.learn.source, { attribution: line.source.attribution })}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * Renders lesson content.
 * - mode "learner": interactive quizzes/reflections; quiz answers never sent to the browser.
 * - mode "preview": for authors and reviewers; shows quiz answer keys, no forms.
 */
export async function LessonBlocks({
  blocks, locale, t, mode = "learner",
}: { blocks: RenderableBlock[]; locale: string; t: Messages; mode?: "learner" | "preview" }) {
  const lineIds = blocks.flatMap((b) => (b.type === "SHABAD" || b.type === "RECITATION" ? ((b.data as { lineIds?: string[] }).lineIds ?? []) : []));
  const lines = new Map((await getLinesForDisplay(lineIds)).map((l) => [l.id, l]));
  const quizIds = blocks.filter((b) => b.type === "QUIZ").map((b) => b.id);
  const quizzes = mode === "learner" ? await getQuizzesForDisplay(quizIds) : {};

  return (
    <div className="space-y-8">
      {blocks.map((b) => {
        const d = b.data as Record<string, unknown>;
        return (
          <section key={b.id} aria-label={t.blockTypes[b.type]} className="space-y-3" data-testid="block">
            <ContentKindBadge kind={b.contentKind} t={t} />
            {b.type === "TEXT" && <Paragraphs {...pickText(d.body, locale)} />}
            {b.type === "SHABAD" && <ShabadLines lineIds={(d.lineIds as string[]) ?? []} lines={lines} t={t} />}
            {b.type === "QUIZ" && (
              <div className="space-y-4">
                <h3 className="text-lg font-medium">{pickText(d.title, locale).text}</h3>
                {mode === "preview" ? (
                  <QuizAnswerKey blockId={b.id} locale={locale} t={t} />
                ) : (
                  <>
                    <QuizForm blockId={b.id} questions={quizzes[b.id] ?? []} locale={locale} t={t} />
                    <Suspense fallback={null}>
                      <QuizResult blockId={b.id} locale={locale} t={t} />
                    </Suspense>
                  </>
                )}
              </div>
            )}
            {b.type === "ASSIGNMENT" && (
              <div className="space-y-3">
                <Paragraphs {...pickText(d.prompt, locale)} />
                {mode === "learner" && (
                  <Suspense fallback={null}>
                    <ReflectionArea blockId={b.id} t={t} />
                  </Suspense>
                )}
              </div>
            )}
            {b.type === "RECITATION" && (() => {
              const referenceSrc = typeof d.referenceAudioId === "string" ? `/api/audio/${d.referenceAudioId}` : undefined;
              const reciter = typeof d.reciter === "string" ? d.reciter : undefined;
              return (
                <div className="space-y-4">
                  <h3 className="text-lg font-medium">{pickText(d.title, locale).text}</h3>
                  {d.instructions != null && <Paragraphs {...pickText(d.instructions, locale)} />}
                  <div className="space-y-3 rounded-md border border-border p-4">
                    <p className="text-sm font-medium">{t.recitation.readThis}</p>
                    {typeof d.practiceText === "string" && (
                      <p lang="pa" className="whitespace-pre-line text-3xl leading-relaxed" style={{ fontFamily: "var(--font-gurmukhi)" }} data-testid="practice-text">
                        {d.practiceText}
                      </p>
                    )}
                    {Array.isArray(d.lineIds) && d.lineIds.length > 0 && (
                      <div className="space-y-2">
                        <ContentKindBadge kind="SCRIPTURE" t={t} />
                        <ShabadLines lineIds={d.lineIds as string[]} lines={lines} t={t} />
                      </div>
                    )}
                  </div>
                  {mode === "preview" ? (
                    <>
                      {referenceSrc && <ReferencePlayer src={referenceSrc} reciter={reciter} t={t.recitation} />}
                      <p className="text-sm text-muted">{t.recitation.preview}</p>
                    </>
                  ) : (
                    <Suspense fallback={null}>
                      <RecitationArea blockId={b.id} referenceSrc={referenceSrc} reciter={reciter} t={t} />
                    </Suspense>
                  )}
                </div>
              );
            })()}
            {b.type === "AUDIO" && (
              <div>
                <h3 className="font-medium">{pickText(d.title, locale).text}</h3>
                <audio controls preload="none" src={String(d.url)} className="mt-2 w-full">
                  {t.learn.audioUnsupported}
                </audio>
                <Transcript value={d.transcript} locale={locale} t={t} />
              </div>
            )}
            {b.type === "VIDEO" && (() => {
              const embed = videoEmbed(String(d.url));
              const title = pickText(d.title, locale).text;
              return (
                <div>
                  <h3 className="font-medium">{title}</h3>
                  <div className="mt-2 aspect-video w-full overflow-hidden rounded-md bg-black">
                    {embed.kind === "iframe" ? (
                      <ClickToLoadVideo src={embed.src} title={title} loadLabel={t.offline.loadVideo} notice={format(t.offline.videoNotice, { host: new URL(embed.src).hostname })} />
                    ) : (
                      <video controls preload="none" src={embed.src} className="h-full w-full">
                        {typeof d.captionsUrl === "string" && <track kind="captions" src={d.captionsUrl} default />}
                      </video>
                    )}
                  </div>
                  <Transcript value={d.transcript} locale={locale} t={t} />
                </div>
              );
            })()}
          </section>
        );
      })}
    </div>
  );
}
