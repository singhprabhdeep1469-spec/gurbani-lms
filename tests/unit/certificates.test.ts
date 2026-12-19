import { describe, expect, it } from "vitest";
import { eligibility, generateVerificationCode, normalizeCode, pdfCanRender, validateCertificateName } from "@/lib/certificates";

describe("eligibility", () => {
  const base = { lessonIds: ["a", "b"], completed: new Set(["a", "b"]), quizzes: [] };
  it("requires every lesson", () => {
    expect(eligibility(base).eligible).toBe(true);
    expect(eligibility({ ...base, completed: new Set(["a"]) }).missingLessons).toEqual(["b"]);
  });
  it("requires every quiz passed at 70%", () => {
    const quizzes = [{ blockId: "q1", lessonId: "a", best: 0.7 }, { blockId: "q2", lessonId: "b", best: 0.5 }, { blockId: "q3", lessonId: "b", best: null }];
    const r = eligibility({ ...base, quizzes });
    expect(r.eligible).toBe(false);
    expect(r.quizzesBelow.map((q) => q.blockId)).toEqual(["q2", "q3"]);
  });
  it("never issues for an empty course", () => {
    expect(eligibility({ lessonIds: [], completed: new Set(), quizzes: [] }).eligible).toBe(false);
  });
});

describe("verification codes", () => {
  it("has the expected shape and normalises typed input", () => {
    const code = generateVerificationCode();
    expect(code).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
    expect(normalizeCode(code.toLowerCase().replace(/-/g, " "))).toBe(code);
  });
  it("rejects codes with ambiguous characters or the wrong length", () => {
    expect(normalizeCode("ABCD-EFGH-IJKL")).toBeNull(); // I, L not in alphabet
    expect(normalizeCode("ABCD-EFGH")).toBeNull();
  });
  it("is not obviously repetitive", () => {
    const codes = new Set(Array.from({ length: 500 }, () => generateVerificationCode()));
    expect(codes.size).toBe(500);
  });
});

describe("names", () => {
  it("accepts names in any script", () => {
    expect(validateCertificateName("  Harpreet   Kaur ")).toEqual({ ok: true, name: "Harpreet Kaur" });
    expect(validateCertificateName("ਹਰਪ੍ਰੀਤ ਕੌਰ").ok).toBe(true);
    expect(validateCertificateName("Seán O’Brien-Singh").ok).toBe(true);
  });
  it("rejects markup, digits-only and extremes", () => {
    expect(validateCertificateName("<script>").ok).toBe(false);
    expect(validateCertificateName("1234").ok).toBe(false);
    expect(validateCertificateName("A").ok).toBe(false);
  });
  it("only allows PDF rendering for scripts that need no shaping", () => {
    const all = () => true;
    expect(pdfCanRender("Harpreet Kaur", all)).toBe(true);
    expect(pdfCanRender("ਹਰਪ੍ਰੀਤ ਕੌਰ", all)).toBe(false);
    expect(pdfCanRender("Harpreet", (cp) => cp !== "H".codePointAt(0))).toBe(false);
  });
});
