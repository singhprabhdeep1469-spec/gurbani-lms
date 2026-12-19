"use client";
import { useState } from "react";
import { btnSecondary, inputCls } from "@/components/forms";
import { format, type Messages } from "@/i18n";
import { useRecorder } from "./use-recorder";

/**
 * Reference recording for a RECITATION block. Lives inside the block's form, so the upload
 * controls have no `name` (they are not submitted); only the hidden referenceAudioId is.
 */
export function ReferenceField({
  lessonId, idPrefix, current, t, tr,
}: { lessonId: string; idPrefix: string; current?: { id: string; reciter?: string }; t: Messages["teachRecitation"]; tr: Messages["recitation"] }) {
  const [audio, setAudio] = useState(current);
  const [reciter, setReciter] = useState("");
  const [rights, setRights] = useState(false);
  const [file, setFile] = useState<Blob | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rec = useRecorder(300);

  async function upload(blob: Blob | null) {
    setStatus(null);
    if (!blob) return setStatus(t.errors.empty);
    setBusy(true);
    const body = new FormData();
    body.set("lessonId", lessonId);
    body.set("file", blob, "reference");
    body.set("reciter", reciter);
    if (rights) body.set("rights", "on");
    try {
      const res = await fetch("/api/audio/reference", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { id?: string; reciter?: string; error?: string };
      if (!res.ok || !json.id) return setStatus(t.errors[json.error as keyof typeof t.errors] ?? t.errors.failed);
      setAudio({ id: json.id, reciter: json.reciter });
      setStatus(t.uploaded);
      rec.reset();
    } catch {
      setStatus(t.errors.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="space-y-3 rounded-md border border-border p-3">
      <legend className="px-1 text-sm font-medium">{t.reference}</legend>
      <input type="hidden" name="referenceAudioId" value={audio?.id ?? ""} />
      {audio ? (
        <div className="space-y-2" data-testid="reference-current">
          <p className="text-sm">{format(t.current, { name: audio.reciter ?? "" })}</p>
          <audio controls preload="none" src={`/api/audio/${audio.id}`} className="w-full" />
          <button type="button" className={btnSecondary} onClick={() => setAudio(undefined)}>{t.remove}</button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-reciter`} className="block text-sm font-medium">{t.reciter}</label>
            <input id={`${idPrefix}-reciter`} value={reciter} onChange={(e) => setReciter(e.target.value)} className={inputCls} maxLength={120} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={rights} onChange={(e) => setRights(e.target.checked)} />
            <span>{t.rights}</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${idPrefix}-file`} className="sr-only">{t.reference}</label>
            <input id={`${idPrefix}-file`} type="file" accept="audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => void upload(file)}>{busy ? t.uploading : t.upload}</button>
          </div>
          {rec.state !== "unsupported" && (
            <details>
              <summary className="cursor-pointer text-sm">{t.recordHere}</summary>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {rec.state === "recording" ? (
                  <button type="button" className={btnSecondary} onClick={rec.stop}>■ {tr.stop} ({rec.seconds} s)</button>
                ) : (
                  <button type="button" className={btnSecondary} onClick={() => void rec.start()}>🎙 {tr.record}</button>
                )}
                {rec.url && (
                  <>
                    <audio controls src={rec.url} />
                    <button type="button" className={btnSecondary} disabled={busy} onClick={() => void upload(rec.blob)}>{t.useThis}</button>
                  </>
                )}
              </div>
              {rec.state === "denied" && <p className="text-sm" role="alert">{tr.micDenied}</p>}
            </details>
          )}
          <p className="text-sm text-muted">{t.reviewNote}</p>
        </div>
      )}
      {status && <p role="status" data-testid="reference-status" className="text-sm">{status}</p>}
    </fieldset>
  );
}
