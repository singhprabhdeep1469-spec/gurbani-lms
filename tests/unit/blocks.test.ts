import { describe, expect, it } from "vitest";
import { parseBlock, parseLineIds, videoEmbed } from "@/lib/blocks";
import { pickText, slugify } from "@/lib/localized";

describe("parseBlock", () => {
  it("accepts a teaching text block with English", () => {
    const r = parseBlock("TEXT", "TEACHING", { body: { en: "Hello", pa: "" } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual({ body: { en: "Hello" } });
  });
  it("requires English text so reviewers share a language", () => {
    expect(parseBlock("TEXT", "TEACHING", { body: { pa: "ਸਤਿ" } }).ok).toBe(false);
  });
  it("only allows SCRIPTURE on SHABAD blocks, and only SCRIPTURE there", () => {
    expect(parseBlock("TEXT", "SCRIPTURE", { body: { en: "x" } }).ok).toBe(false);
    expect(parseBlock("SHABAD", "COMMENTARY", { lineIds: ["banidb:1"] }).ok).toBe(false);
    expect(parseBlock("SHABAD", "SCRIPTURE", { lineIds: ["banidb:1"] }).ok).toBe(true);
  });
  it("never lets a teacher label their own text as a translation", () => {
    expect(parseBlock("TEXT", "TRANSLATION", { body: { en: "x" } }).ok).toBe(false);
  });
  it("rejects shabad blocks that try to carry text instead of ids", () => {
    expect(parseBlock("SHABAD", "SCRIPTURE", { lineIds: ["some typed words"] }).ok).toBe(false);
  });
  it("requires a transcript and https for video", () => {
    const base = { url: "https://youtu.be/abc", title: { en: "T" } };
    expect(parseBlock("VIDEO", "TEACHING", base).ok).toBe(false);
    expect(parseBlock("VIDEO", "TEACHING", { ...base, transcript: { en: "words" } }).ok).toBe(true);
    expect(parseBlock("VIDEO", "TEACHING", { ...base, url: "http://x.org/v.mp4", transcript: { en: "w" } }).ok).toBe(false);
  });
});

describe("helpers", () => {
  it("parses line ids from free text", () => {
    expect(parseLineIds("banidb:1, banidb:2\nbanidb:3")).toEqual(["banidb:1", "banidb:2", "banidb:3"]);
  });
  it("uses privacy-enhanced YouTube embeds", () => {
    expect(videoEmbed("https://www.youtube.com/watch?v=abc").src).toBe("https://www.youtube-nocookie.com/embed/abc");
    expect(videoEmbed("https://cdn.example.org/a.mp4")).toEqual({ kind: "file", src: "https://cdn.example.org/a.mp4" });
  });
  it("falls back to English, then any language", () => {
    expect(pickText({ en: "Hi", pa: "ਹਾਂਜੀ" }, "pa").text).toBe("ਹਾਂਜੀ");
    expect(pickText({ en: "Hi" }, "pa")).toEqual({ text: "Hi", lang: "en" });
    expect(pickText({ pa: "ਹਾਂਜੀ" }, "en").lang).toBe("pa");
  });
  it("slugifies", () => expect(slugify("Japji Sahib: Pauri 1–5")).toBe("japji-sahib-pauri-1-5"));
});
