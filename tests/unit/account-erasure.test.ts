import { describe, expect, it } from "vitest";
import { FORMER_TEACHER_USER, keepsCourseOnErasure } from "@/lib/account-erasure";

const none = { enrollments: 0, certificates: 0 };

describe("teacher account erasure", () => {
  it("keeps courses learners see and deletes the rest", () => {
    expect(keepsCourseOnErasure({ status: "PUBLISHED", ...none })).toBe(true);
    expect(keepsCourseOnErasure({ status: "ARCHIVED", ...none })).toBe(true);
    expect(keepsCourseOnErasure({ status: "DRAFT", ...none })).toBe(false);
    expect(keepsCourseOnErasure({ status: "IN_REVIEW", ...none })).toBe(false);
  });

  it("keeps a course under revision that learners are enrolled in or hold certificates for", () => {
    expect(keepsCourseOnErasure({ status: "DRAFT", enrollments: 3, certificates: 0 })).toBe(true);
    expect(keepsCourseOnErasure({ status: "IN_REVIEW", enrollments: 0, certificates: 1 })).toBe(true);
  });

  it("uses a reserved address that can never receive a sign-in link", () => {
    expect(FORMER_TEACHER_USER.email.endsWith(".invalid")).toBe(true);
  });
});
