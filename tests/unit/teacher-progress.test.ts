import { describe, expect, it } from "vitest";
import { learnerLabel, maskEmail, summariseCourseProgress, type LearnerInput } from "@/lib/teacher-progress";

const d = (s: string) => new Date(`2026-12-${s}T10:00:00Z`);
const learner = (id: string, name: string | null, completed: [string, string][], best: [string, number][] = []): LearnerInput => ({
  id, name, email: `${id}@example.test`, enrolledAt: d("01"),
  completed: completed.map(([lessonId, day]) => ({ lessonId, at: d(day) })),
  quizBest: new Map(best), hasCertificate: false,
});

describe("teacher progress view", () => {
  it("masks emails and prefers names", () => {
    expect(maskEmail("singh.p@example.com")).toBe("s•••@example.com");
    expect(maskEmail("x")).toBe("•••");
    expect(learnerLabel({ name: "  Harpreet ", email: "h@e.test" })).toBe("Harpreet");
    expect(learnerLabel({ name: "", email: "h@e.test" })).toBe("h•••@e.test");
  });

  it("lists learners by name, never by progress, and totals each lesson and quiz", () => {
    const lessons = [{ id: "l1" }, { id: "l2" }];
    const quizzes = [{ blockId: "q1", lessonId: "l2" }];
    const s = summariseCourseProgress(lessons, quizzes, [
      learner("u1", "Zorawar", [["l1", "03"], ["l2", "05"], ["other", "09"]], [["q1", 0.5]]),
      learner("u2", "Amrit", [], []),
      learner("u3", "Gurleen", [["l1", "04"]], [["q1", 1]]),
    ]);
    expect(s.rows.map((r) => r.label)).toEqual(["Amrit", "Gurleen", "Zorawar"]);
    const z = s.rows[2];
    expect(z.done).toBe(2); // the other course's lesson doesn't count
    expect(z.lastCompletedAt).toEqual(d("05"));
    expect(s.rows[0].lastCompletedAt).toBeNull();
    expect(s.rows.map((r) => r.quizBest)).toEqual([[null], [1], [0.5]]);
    expect(s.perLesson).toEqual([{ lessonId: "l1", completed: 2 }, { lessonId: "l2", completed: 1 }]);
    expect(s.perQuiz).toEqual([{ blockId: "q1", lessonId: "l2", attempted: 2, averageBest: 0.75 }]);
    expect(s).toMatchObject({ enrolled: 3, finished: 1 });
  });
});
