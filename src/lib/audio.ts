/**
 * Audio rules for recitation practice. Pure functions only.
 * Learner recordings are personal data: they stay on the device unless the learner sends
 * them, they are visible only to the learner and the course's teacher, and they expire.
 */

/** Learner takes: 2 minutes of Opus at ~24 kbit/s is ~360 KB; 2 MB leaves room for AAC/Safari. */
export const MAX_RECORDING_BYTES = 2_000_000;
export const MAX_RECORDING_SECONDS = 120;
/** Teacher reference clips. */
// Under the 4.5 MB request limit of serverless hosts such as Vercel.
export const MAX_REFERENCE_BYTES = 4_000_000;
/** Learner recordings are deleted after this many days (data minimisation). */
export const RECORDING_RETENTION_DAYS = 90;
/** Takes a learner may send per day (stops a stuck client from filling storage). */
export const MAX_RECORDINGS_PER_DAY = 30;
/** Version of the voice-recording notice; bump when its wording changes materially. */
export const VOICE_NOTICE_VERSION = "voice-2026-12-draft";

export type AudioMime = "audio/webm" | "audio/ogg" | "audio/mp4" | "audio/mpeg" | "audio/wav";

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/**
 * Identifies the container from the file's first bytes. The browser-declared type is never
 * trusted. Returns null for anything that isn't one of the audio formats we accept.
 */
export function detectAudioType(b: Uint8Array): AudioMime | null {
  if (b.length < 12) return null;
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return "audio/webm"; // Matroska/WebM (Chrome, Firefox, Android)
  if (startsWith(b, ascii("OggS"))) return "audio/ogg";
  if (startsWith(b, ascii("ftyp"), 4)) return "audio/mp4"; // MP4/M4A (Safari, iOS)
  if (startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WAVE"), 8)) return "audio/wav";
  if (startsWith(b, ascii("ID3")) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  return null;
}

export const extensionFor: Record<AudioMime, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav",
};

/**
 * Parses a single-range HTTP Range header (Safari needs ranges to play audio).
 * null = no/unsupported header (send the whole file); "unsatisfiable" = answer 416.
 */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "unsatisfiable" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start: number, end: number;
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (suffix === 0) return "unsatisfiable";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}

export function expiryFrom(now: Date, days = RECORDING_RETENTION_DAYS): Date {
  return new Date(now.getTime() + days * 86_400_000);
}

/** The best format this browser can record, smallest first. Empty string = browser default. */
export function pickRecordingMime(isSupported: (type: string) => boolean): string {
  const candidates = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];
  return candidates.find((c) => isSupported(c)) ?? "";
}
