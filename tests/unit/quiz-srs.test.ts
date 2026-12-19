import { describe, expect, it } from "vitest";
import { answersFromForm, gradeQuiz, matchingRightOrder, parseMcqOptions, parsePairs, parseTerm, seededShuffle } from "@/lib/quiz";
import { review, NEW_CARD } from "@/lib/srs";

describe("terms", () => {
  it("parses plain teaching text and line references", () => {
    expect(parseTerm("ਕ")).toEqual({ text: "ਕ" });
    expect(parseTerm("@banidb:123#4")).toEqual({ lineId: "banidb:123", wordIndex: 4 });
  });
  it("refuses malformed references instead of showing them as text", () => {
    expect(parseTerm("@banidb:123")).toBeNull();
    expect(parseTerm("")).toBeNull();
  });
});

describe("authoring parsers", () => {
  it("parses MCQ options with optional Punjabi and a correct number", () => {
    const r = parseMcqOptions("One\nTwo\n\nThree", "ਇੱਕ\n\n", "2");
    expect(r.ok && r.options).toEqual([
      { id: "o1", text: { en: "One", pa: "ਇੱਕ" } },
      { id: "o2", text: { en: "Two" } },
      { id: "o3", text: { en: "Three" } },
    ]);
    expect(r.ok && r.answer).toBe("o2");
    expect(parseMcqOptions("Only one", "", "1").ok).toBe(false);
    expect(parseMcqOptions("A\nB", "", "3").ok).toBe(false);
  });
  it("parses term = meaning lines", () => {
    const r = parsePairs("ਕ = the letter kakka\n@banidb:1#0 = meaning = ਅਰਥ");
    expect(r.ok && r.pairs).toEqual([
      { left: { text: "ਕ" }, right: { en: "the letter kakka" } },
      { left: { lineId: "banidb:1", wordIndex: 0 }, right: { en: "meaning", pa: "ਅਰਥ" } },
    ]);
    expect(parsePairs("no equals sign").ok).toBe(false);
  });
});

describe("shuffle", () => {
  it("is deterministic per seed and a permutation", () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(seededShuffle(items, "x")).toEqual(seededShuffle(items, "x"));
    expect([...seededShuffle(items, "x")].sort()).toEqual(items);
  });
});

describe("grading", () => {
  const pairs = [{ id: "p1" }, { id: "p2" }, { id: "p3" }];
  const questions = [
    { id: "q1", type: "MCQ" as const, answer: "o2" },
    { id: "q2", type: "MATCHING" as const, pairs },
  ];
  it("grades MCQ and matching with partial credit", () => {
    const order = matchingRightOrder("q2", pairs);
    const correctPicks = pairs.map((p) => order.indexOf(p.id));
    const allRight = gradeQuiz(questions, { q1: "o2", q2: correctPicks });
    expect(allRight.score).toBe(1);
    const partial = gradeQuiz(questions, { q1: "o1", q2: [correctPicks[0], null, null] });
    expect(partial.results[0].correct).toBe(false);
    expect(partial.results[1].score).toBeCloseTo(1 / 3);
    expect(partial.score).toBeCloseTo(1 / 6);
  });
  it("treats missing answers as wrong", () => {
    expect(gradeQuiz(questions, {}).score).toBe(0);
  });
  it("reads answers from a form and ignores out-of-range picks", () => {
    const f = new FormData();
    f.set("q:q1", "o2");
    f.set("q:q2:0", "1");
    f.set("q:q2:1", "99");
    expect(answersFromForm(f, questions)).toEqual({ q1: "o2", q2: [1, null, null] });
  });
});

describe("spaced repetition", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  it("schedules a new card for tomorrow, then 3 days, then by ease", () => {
    const s1 = review(NEW_CARD, "GOOD", now);
    expect(s1.intervalDays).toBe(1);
    const s2 = review(s1, "GOOD", now);
    expect(s2.intervalDays).toBe(3);
    const s3 = review(s2, "GOOD", now);
    expect(s3.intervalDays).toBe(Math.round(3 * 2.5));
  });
  it("resets on AGAIN and lowers ease, never below 1.3", () => {
    let s = { ...NEW_CARD, ease: 1.35, intervalDays: 10, repetitions: 4 };
    const r = review(s, "AGAIN", now);
    expect(r.repetitions).toBe(0);
    expect(r.ease).toBe(1.3);
    expect(r.dueAt.getTime() - now.getTime()).toBe(10 * 60_000);
    s = { ...r, intervalDays: 0 };
    expect(review(s, "HARD", now).intervalDays).toBe(1);
  });
  it("makes EASY longer than GOOD and caps at a year", () => {
    const base = { ease: 2.5, intervalDays: 10, repetitions: 3 };
    expect(review(base, "EASY", now).intervalDays).toBeGreaterThan(review(base, "GOOD", now).intervalDays);
    expect(review({ ease: 3, intervalDays: 300, repetitions: 9 }, "EASY", now).intervalDays).toBe(365);
  });
});
