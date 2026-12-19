import { describe, expect, it } from "vitest";
import { detectAudioType, expiryFrom, parseRange, pickRecordingMime } from "@/lib/audio";
import { parseBlock } from "@/lib/blocks";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)).concat(Array(16).fill(0)));

describe("detectAudioType", () => {
  it("recognises the formats browsers record and teachers upload", () => {
    expect(detectAudioType(bytes([0x1a, 0x45, 0xdf, 0xa3]))).toBe("audio/webm");
    expect(detectAudioType(bytes("OggS"))).toBe("audio/ogg");
    expect(detectAudioType(bytes([0, 0, 0, 0x20], "ftypM4A "))).toBe("audio/mp4");
    expect(detectAudioType(bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBe("audio/wav");
    expect(detectAudioType(bytes("ID3"))).toBe("audio/mpeg");
    expect(detectAudioType(bytes([0xff, 0xfb]))).toBe("audio/mpeg");
  });
  it("rejects everything else, whatever the browser claims", () => {
    expect(detectAudioType(bytes("<html>"))).toBeNull();
    expect(detectAudioType(bytes([0x89], "PNG"))).toBeNull();
    expect(detectAudioType(new Uint8Array(4))).toBeNull();
  });
});

describe("parseRange", () => {
  it("handles the ranges audio players send", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=0-1", 100)).toEqual({ start: 0, end: 1 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
  });
  it("refuses impossible ranges and ignores multi-range", () => {
    expect(parseRange("bytes=100-", 100)).toBe("unsatisfiable");
    expect(parseRange("bytes=5-2", 100)).toBe("unsatisfiable");
    expect(parseRange("bytes=0-1,5-6", 100)).toBeNull();
  });
});

describe("recordings", () => {
  it("expire after 90 days", () => {
    expect(expiryFrom(new Date("2026-01-01T00:00:00Z")).toISOString()).toBe("2026-04-01T00:00:00.000Z");
  });
  it("prefers small Opus, falls back to AAC for Safari", () => {
    expect(pickRecordingMime(() => true)).toBe("audio/webm;codecs=opus");
    expect(pickRecordingMime((t) => t.startsWith("audio/mp4"))).toBe("audio/mp4;codecs=mp4a.40.2");
    expect(pickRecordingMime(() => false)).toBe("");
  });
});

describe("RECITATION blocks", () => {
  const base = { title: { en: "Read the first five letters" } };
  it("needs something to read", () => {
    expect(parseBlock("RECITATION", "TEACHING", base).ok).toBe(false);
    expect(parseBlock("RECITATION", "TEACHING", { ...base, practiceText: "ੳ ਅ ੲ ਸ ਹ" }).ok).toBe(true);
    expect(parseBlock("RECITATION", "TEACHING", { ...base, lineIds: ["banidb:1"] }).ok).toBe(true);
  });
  it("requires the reciter's name with a reference recording", () => {
    const withAudio = { ...base, practiceText: "ੳ", referenceAudioId: "cmabcdefghijklmnopqrstuvw" };
    expect(parseBlock("RECITATION", "TEACHING", withAudio).ok).toBe(false);
    expect(parseBlock("RECITATION", "TEACHING", { ...withAudio, reciter: "Bhai Example Singh" }).ok).toBe(true);
  });
  it("can only be teaching material", () => {
    expect(parseBlock("RECITATION", "SCRIPTURE", { ...base, practiceText: "ੳ" }).ok).toBe(false);
  });
});
