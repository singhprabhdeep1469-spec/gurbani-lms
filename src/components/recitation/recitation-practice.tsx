"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { btnPrimary, btnSecondary } from "@/components/forms";
import { format, type Messages } from "@/i18n";
import { MAX_RECORDING_SECONDS, RECORDING_RETENTION_DAYS } from "@/lib/audio";
import { useRecorder } from "./use-recorder";

type T = Messages["recitation"];

export function ReferencePlayer({
  src, reciter, t, audioRef,
}: { src: string; reciter?: string; t: T; audioRef?: React.RefObject<HTMLAudioElement | null> }) {
  const own = useRef<HTMLAudioElement>(null);
  const ref = audioRef ?? own;
  return (
    <div className="space-y-2" data-testid="reference">
      <p className="font-medium">{t.reference}</p>
      <audio ref={ref} controls preload="none" src={src} className="w-full" />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {reciter && <span className="text-muted">{format(t.referenceBy, { name: reciter })}</span>}
        <label className="ms-auto flex items-center gap-2">
          {t.speed}
          <select className="rounded-md border border-border bg-surface px-2 py-1" defaultValue="1" onChange={(e) => { if (ref.current) ref.current.playbackRate = Number(e.target.value); }}>
            <option value="0.75">{t.slow}</option>
            <option value="1">{t.normal}</option>
          </select>
        </label>
      </div>
    </div>
  );
}

/** Record, listen back and compare with the reference. Nothing is uploaded until the learner presses Send. */
export function RecitationPractice({
  blockId, referenceSrc, reciter, signedIn, needsConsent, t,
}: { blockId: string; referenceSrc?: string; reciter?: string; signedIn: boolean; needsConsent: boolean; t: T }) {
  const rec = useRecorder();
  const router = useRouter();
  const mine = useRef<HTMLAudioElement>(null);
  const reference = useRef<HTMLAudioElement>(null);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function compare() {
    const r = reference.current, m = mine.current;
    if (!r || !m) return;
    r.currentTime = 0;
    r.onended = () => { r.onended = null; m.currentTime = 0; void m.play(); };
    void r.play();
  }

  async function send() {
    if (!rec.blob) return;
    setSending(true);
    setError(null);
    const body = new FormData();
    body.set("blockId", blockId);
    body.set("file", rec.blob, "recording");
    if (consent) body.set("consent", "on");
    body.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    try {
      const res = await fetch("/api/recitations", { method: "POST", body });
      if (!res.ok) {
        const code = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "failed";
        setError(t.errors[code as keyof T["errors"]] ?? t.errors.failed);
        return;
      }
      rec.reset();
      router.refresh();
    } catch {
      setError(t.errors.failed);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="recitation-practice">
      {referenceSrc && <ReferencePlayer src={referenceSrc} reciter={reciter} t={t} audioRef={reference} />}

      {(rec.state === "unsupported" || rec.state === "denied") && (
        <div className="space-y-2">
          <p role="alert">{rec.state === "denied" ? t.micDenied : t.unsupported}</p>
          <label className="block">
            <span className="font-medium">{t.chooseFile}</span>
            <input type="file" accept="audio/*" capture="user" className="mt-1 block" onChange={(e) => { const f = e.target.files?.[0]; if (f) rec.setRecording(f); }} />
          </label>
        </div>
      )}

      {rec.state === "idle" && <button type="button" className={btnPrimary} onClick={() => void rec.start()}>🎙 {t.record}</button>}
      {rec.state === "recording" && (
        <div className="flex items-center gap-3">
          <button type="button" className={btnPrimary} onClick={rec.stop}>■ {t.stop}</button>
          <span role="status" aria-live="polite">{format(t.recording, { s: rec.seconds, max: MAX_RECORDING_SECONDS })}</span>
        </div>
      )}

      {rec.url && (
        <div className="space-y-3 rounded-md border border-border p-3" data-testid="my-take">
          <p className="font-medium">{t.yourTake}</p>
          <audio ref={mine} controls src={rec.url} className="w-full" />
          <div className="flex flex-wrap gap-2">
            {referenceSrc && <button type="button" className={btnSecondary} onClick={compare}>{t.compare}</button>}
            <button type="button" className={btnSecondary} onClick={() => { rec.reset(); }}>{t.again}</button>
          </div>
          <p className="text-sm text-muted">{t.localOnly}</p>
          {signedIn ? (
            <div className="space-y-2 border-t border-border pt-3">
              {needsConsent && (
                <div className="space-y-2">
                  <p className="font-medium">{t.noticeTitle}</p>
                  <p className="text-sm">{format(t.notice, { days: RECORDING_RETENTION_DAYS })}</p>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <span>{t.agree}</span>
                  </label>
                </div>
              )}
              <button type="button" className={btnPrimary} disabled={sending || (needsConsent && !consent)} onClick={() => void send()}>
                {sending ? t.sending : t.send}
              </button>
              {error && <p role="alert" data-testid="recitation-error" className="text-red-800 dark:text-red-300">{error}</p>}
            </div>
          ) : (
            <Link href="/sign-in" className="underline">{t.signIn}</Link>
          )}
        </div>
      )}
    </div>
  );
}
