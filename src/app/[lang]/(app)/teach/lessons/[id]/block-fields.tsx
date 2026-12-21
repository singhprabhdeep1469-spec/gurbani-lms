import { inputCls, LocalizedFields } from "@/components/forms";
import type { ContentKind } from "@/generated/prisma/enums";
import type { Messages } from "@/i18n";
import { ALLOWED_KINDS, type AuthorableBlockType } from "@/lib/blocks";
import { ReferenceField } from "@/components/recitation/reference-field";

/** Fields for one block type, optionally pre-filled with an existing block's data. */
export function BlockFields({
  type, t, idPrefix, kind, data, lessonId,
}: { type: AuthorableBlockType; t: Messages; idPrefix: string; kind?: ContentKind; data?: Record<string, unknown>; lessonId: string }) {
  const kinds = ALLOWED_KINDS[type];
  return (
    <div className="space-y-3">
      <input type="hidden" name="type" value={type} />
      {kinds.length > 1 && (
        <fieldset>
          <legend className="text-sm font-medium">{t.teach.contentKind}</legend>
          {kinds.map((k) => (
            <label key={k} className="me-4 inline-flex items-center gap-2">
              <input type="radio" name="contentKind" value={k} defaultChecked={(kind ?? kinds[0]) === k} />
              {t.kinds[k]}
            </label>
          ))}
          <p className="text-sm text-muted">{t.kindHelp.COMMENTARY}</p>
        </fieldset>
      )}
      {type === "TEXT" && (
        <LocalizedFields idPrefix={idPrefix} name="body" labelEn={t.teach.bodyEn} labelPa={t.teach.bodyPa} value={data?.body} multiline />
      )}
      {type === "SHABAD" && (
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-lines`} className="block text-sm font-medium">{t.teach.lineIds}</label>
          <textarea
            id={`${idPrefix}-lines`} name="lineIds" rows={2} className={`${inputCls} font-mono`} required
            defaultValue={((data?.lineIds as string[]) ?? []).join(", ")} aria-describedby={`${idPrefix}-lines-help`}
          />
          <p id={`${idPrefix}-lines-help`} className="text-sm text-muted">{t.teach.lineIdsHelp}</p>
        </div>
      )}
      {type === "QUIZ" && (
        <LocalizedFields idPrefix={idPrefix} name="quizTitle" labelEn={t.teachQuiz.titleEn} labelPa={t.teach.titlePa} value={data?.title} />
      )}
      {type === "ASSIGNMENT" && (
        <LocalizedFields idPrefix={idPrefix} name="assignmentPrompt" labelEn={t.teachQuiz.promptAssignmentEn} labelPa={t.teachQuiz.promptAssignmentPa} value={data?.prompt} multiline />
      )}
      {type === "RECITATION" && (
        <>
          <LocalizedFields idPrefix={idPrefix} name="recTitle" labelEn={t.teachRecitation.titleEn} labelPa={t.teach.titlePa} value={data?.title} />
          <LocalizedFields idPrefix={idPrefix} name="recInstructions" labelEn={t.teachRecitation.instructionsEn} labelPa={t.teachRecitation.instructionsPa} value={data?.instructions} multiline required={false} />
          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-practice`} className="block text-sm font-medium">{t.teachRecitation.practiceText}</label>
            <textarea id={`${idPrefix}-practice`} name="practiceText" lang="pa" rows={3} maxLength={2000} className={`${inputCls} text-xl`}
              defaultValue={String(data?.practiceText ?? "")} aria-describedby={`${idPrefix}-practice-help`} />
            <p id={`${idPrefix}-practice-help`} className="text-sm text-muted">{t.teachRecitation.practiceHelp}</p>
          </div>
          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-rlines`} className="block text-sm font-medium">{t.teachRecitation.lineIds}</label>
            <input id={`${idPrefix}-rlines`} name="lineIds" className={`${inputCls} font-mono`} defaultValue={((data?.lineIds as string[]) ?? []).join(", ")} />
          </div>
          <ReferenceField
            lessonId={lessonId} idPrefix={idPrefix} t={t.teachRecitation} tr={t.recitation}
            current={typeof data?.referenceAudioId === "string" ? { id: data.referenceAudioId, reciter: String(data.reciter ?? "") } : undefined}
          />
        </>
      )}
      {(type === "AUDIO" || type === "VIDEO") && (
        <>
          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-url`} className="block text-sm font-medium">{t.teach.url}</label>
            <input id={`${idPrefix}-url`} name="url" type="url" required defaultValue={String(data?.url ?? "")} className={inputCls} />
          </div>
          <LocalizedFields idPrefix={idPrefix} name="mediaTitle" labelEn={t.teach.mediaTitleEn} labelPa={t.teach.titlePa} value={data?.title} />
          <LocalizedFields idPrefix={idPrefix} name="transcript" labelEn={t.teach.transcriptEn} labelPa={t.teach.transcriptPa} value={data?.transcript} multiline />
          {type === "VIDEO" && (
            <div className="space-y-1">
              <label htmlFor={`${idPrefix}-cc`} className="block text-sm font-medium">{t.teach.captionsUrl}</label>
              <input id={`${idPrefix}-cc`} name="captionsUrl" type="url" defaultValue={String(data?.captionsUrl ?? "")} className={inputCls} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
