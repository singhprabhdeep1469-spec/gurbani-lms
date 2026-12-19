"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MAX_RECORDING_SECONDS, pickRecordingMime } from "@/lib/audio";

const noopSubscribe = () => () => {};

export type RecorderState = "idle" | "recording" | "recorded" | "denied" | "unsupported";

/** Microphone recording with MediaRecorder: small Opus where possible, AAC on Safari. Nothing leaves the device. */
export function useRecorder(maxSeconds = MAX_RECORDING_SECONDS) {
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined",
    () => true, // server render assumes support; the client corrects it after hydration
  );
  const [rawState, setState] = useState<RecorderState>("idle");
  const state: RecorderState = !supported && rawState !== "recorded" ? "unsupported" : rawState;
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => () => release(), [release]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const setRecording = useCallback((b: Blob) => {
    setBlob(b);
    setUrl(URL.createObjectURL(b));
    setState("recorded");
  }, []);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setState("denied");
      return;
    }
    const mimeType = pickRecordingMime((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 24_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      release();
      setRecording(new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" }));
    };
    recorder.current = rec;
    setSeconds(0);
    setBlob(null);
    setUrl(null);
    rec.start(1000);
    setState("recording");
    const started = Date.now();
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= maxSeconds) stop();
    }, 250);
  }, [maxSeconds, release, stop, setRecording]);

  const reset = useCallback(() => {
    setBlob(null);
    setUrl(null);
    setState((s) => (s === "denied" ? s : "idle"));
  }, []);

  return { state, seconds, blob, url, start, stop, reset, setRecording };
}
