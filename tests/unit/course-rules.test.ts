import { describe, expect, it } from "vitest";
import type { RoleGrant } from "@/lib/auth/rbac";
import { canDecideReview, canEditCourse, canRevise, canSubmitForReview, reviewReadinessProblems } from "@/lib/course-rules";

const teacher: RoleGrant[] = [{ role: "TEACHER", sangatId: null }];
const reviewer: RoleGrant[] = [{ role: "REVIEWER", sangatId: null }];
const admin: RoleGrant[] = [{ role: "SUPER_ADMIN", sangatId: null }];
const draft = { ownerId: "t1", status: "DRAFT" as const, isTemplate: false };

describe("course rules", () => {
  it("lets owners edit their drafts only", () => {
    expect(canEditCourse(teacher, "t1", draft)).toBe(true);
    expect(canEditCourse(teacher, "t2", draft)).toBe(false);
    expect(canEditCourse(teacher, "t1", { ...draft, status: "IN_REVIEW" })).toBe(false);
    expect(canEditCourse(teacher, "t1", { ...draft, status: "PUBLISHED" })).toBe(false);
  });
  it("keeps templates editable by platform admins only, and never submittable", () => {
    const tpl = { ...draft, isTemplate: true };
    expect(canEditCourse(teacher, "t1", tpl)).toBe(false);
    expect(canEditCourse(admin, "a1", tpl)).toBe(true);
    expect(canSubmitForReview(admin, "a1", tpl)).toBe(false);
  });
  it("requires a different person to decide a review", () => {
    const inReview = { ...draft, status: "IN_REVIEW" as const };
    expect(canDecideReview(reviewer, "r1", inReview)).toBe(true);
    expect(canDecideReview([...teacher, ...reviewer], "t1", inReview)).toBe(false);
    expect(canDecideReview(teacher, "t2", inReview)).toBe(false);
    expect(canDecideReview(reviewer, "r1", draft)).toBe(false);
  });
  it("lets owners revise published courses", () => {
    expect(canRevise(teacher, "t1", { ...draft, status: "PUBLISHED" })).toBe(true);
    expect(canRevise(teacher, "t2", { ...draft, status: "PUBLISHED" })).toBe(false);
  });
  it("blocks review while template notes remain", () => {
    const outline = { modules: [{ lessons: [{ blocks: [{ type: "TEXT", data: { body: { en: "[TEMPLATE] Cover: x" } } }] }] }] };
    expect(reviewReadinessProblems(outline)).toEqual(["Module 1, lesson 1 still has template notes to replace."]);
  });
  it("blocks review of a quiz with no questions", () => {
    const outline = { modules: [{ lessons: [{ blocks: [{ type: "QUIZ", data: {}, questions: [] }] }] }] };
    expect(reviewReadinessProblems(outline)).toEqual(["Module 1, lesson 1 has a quiz with no questions."]);
  });
  it("finds empty modules and lessons", () => {
    expect(reviewReadinessProblems({ modules: [] })).toEqual(["Add at least one module."]);
    expect(reviewReadinessProblems({ modules: [{ lessons: [{ blocks: [] }] }] })).toEqual([
      "Module 1, lesson 1 has no content.",
    ]);
    expect(reviewReadinessProblems({ modules: [{ lessons: [{ blocks: [{ type: "TEXT", data: {} }] }] }] })).toEqual([]);
  });
});
