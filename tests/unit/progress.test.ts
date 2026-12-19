import { describe, expect, it } from "vitest";
import { currentStreak, daysStudiedInWindow, localDay, nextLesson, percent } from "@/lib/progress";
import { angsPerDayNeeded, compressRanges, nextUnreadAng, parseAngRange, TOTAL_ANGS } from "@/lib/sehaj-paath";

describe("localDay", () => {
  const at = new Date("2026-03-10T06:30:00Z");
  it("uses the learner's timezone", () => {
    expect(localDay(at, "America/Vancouver")).toBe("2026-03-09");
    expect(localDay(at, "Asia/Kolkata")).toBe("2026-03-10");
  });
  it("falls back to UTC for unknown zones", () => expect(localDay(at, "Not/AZone")).toBe("2026-03-10"));
});

describe("streaks (gentle)", () => {
  it("counts consecutive days ending today", () => {
    expect(currentStreak(["2026-03-08", "2026-03-09", "2026-03-10"], "2026-03-10")).toBe(3);
  });
  it("keeps yesterday's streak alive until today is over", () => {
    expect(currentStreak(["2026-03-08", "2026-03-09"], "2026-03-10")).toBe(2);
  });
  it("resets after a missed day", () => {
    expect(currentStreak(["2026-03-07"], "2026-03-10")).toBe(0);
  });
  it("handles month boundaries", () => {
    expect(currentStreak(["2026-02-28", "2026-03-01"], "2026-03-01")).toBe(2);
  });
  it("counts days studied in the last 30 days", () => {
    expect(daysStudiedInWindow(["2026-03-10", "2026-02-09", "2026-02-08", "2026-03-10"], "2026-03-10")).toBe(2);
  });
});

describe("lessons", () => {
  it("finds the next incomplete lesson", () => {
    const ls = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(nextLesson(ls, new Set(["a"]))?.id).toBe("b");
    expect(nextLesson(ls, new Set(["a", "b", "c"]))).toBeNull();
  });
  it("computes percentages", () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
  });
});

describe("Sehaj Paath", () => {
  it("parses single Angs and ranges", () => {
    expect(parseAngRange("12")).toEqual([12]);
    expect(parseAngRange("12-14")).toEqual([12, 13, 14]);
    expect(parseAngRange("12 to 13")).toEqual([12, 13]);
  });
  it("rejects invalid or suspicious input", () => {
    expect(parseAngRange("0")).toBeNull();
    expect(parseAngRange(String(TOTAL_ANGS + 1))).toBeNull();
    expect(parseAngRange("15-12")).toBeNull();
    expect(parseAngRange("1-500")).toBeNull();
    expect(parseAngRange("abc")).toBeNull();
  });
  it("compresses ranges", () => {
    expect(compressRanges([3, 1, 2, 7, 9, 10, 2])).toEqual([[1, 3], [7, 7], [9, 10]]);
  });
  it("finds the next unread Ang", () => {
    expect(nextUnreadAng(new Set([1, 2, 4]))).toBe(3);
    expect(nextUnreadAng(new Set(Array.from({ length: TOTAL_ANGS }, (_, i) => i + 1)))).toBeNull();
  });
  it("computes pace to a target date", () => {
    expect(angsPerDayNeeded(0, "2026-01-01", "2026-01-10")).toBe(143);
    expect(angsPerDayNeeded(0, "2026-01-10", "2026-01-01")).toBeNull();
    expect(angsPerDayNeeded(0, "2026-01-10", null)).toBeNull();
  });
});
