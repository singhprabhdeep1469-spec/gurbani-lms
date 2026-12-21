import { describe, expect, it } from "vitest";
import { can, canGrantRole, canReview, type RoleGrant } from "@/lib/auth/rbac";

const student: RoleGrant[] = [{ role: "STUDENT", sangatId: null }];
const teacher: RoleGrant[] = [...student, { role: "TEACHER", sangatId: null }];
const reviewer: RoleGrant[] = [...student, { role: "REVIEWER", sangatId: null }];
const sangatAdmin: RoleGrant[] = [...student, { role: "SANGAT_ADMIN", sangatId: "s1" }];
const superAdmin: RoleGrant[] = [{ role: "SUPER_ADMIN", sangatId: null }];

describe("can()", () => {
  it("gives students no privileged permissions", () => {
    expect(can(student, "course.create")).toBe(false);
    expect(can(student, "user.list")).toBe(false);
  });

  it("lets teachers create courses and review submissions but not review content", () => {
    expect(can(teacher, "course.create")).toBe(true);
    expect(can(teacher, "submission.review")).toBe(true);
    expect(can(teacher, "course.review")).toBe(false);
    expect(can(teacher, "source.verifyLicense")).toBe(false);
  });

  it("scopes sangat admins to their own sangat", () => {
    expect(can(sangatAdmin, "user.list", { sangatId: "s1" })).toBe(true);
    expect(can(sangatAdmin, "user.list", { sangatId: "s2" })).toBe(false);
    expect(can(sangatAdmin, "user.list")).toBe(false);
  });

  it("gives super admins everything, everywhere", () => {
    expect(can(superAdmin, "source.verifyLicense")).toBe(true);
    expect(can(superAdmin, "user.list", { sangatId: "anything" })).toBe(true);
  });
});

describe("canGrantRole()", () => {
  it("lets a super admin grant any role, but scoped roles need a sangat", () => {
    expect(canGrantRole(superAdmin, "REVIEWER", null)).toBe(true);
    expect(canGrantRole(superAdmin, "SANGAT_ADMIN", null)).toBe(false);
    expect(canGrantRole(superAdmin, "SANGAT_ADMIN", "s1")).toBe(true);
  });

  it("lets a sangat admin grant teacher only within their sangat", () => {
    expect(canGrantRole(sangatAdmin, "TEACHER", "s1")).toBe(true);
    expect(canGrantRole(sangatAdmin, "TEACHER", "s2")).toBe(false);
    expect(canGrantRole(sangatAdmin, "TEACHER", null)).toBe(false);
  });

  it("never lets a sangat admin create admins or reviewers", () => {
    expect(canGrantRole(sangatAdmin, "SANGAT_ADMIN", "s1")).toBe(false);
    expect(canGrantRole(sangatAdmin, "SUPER_ADMIN", "s1")).toBe(false);
    expect(canGrantRole(sangatAdmin, "REVIEWER", "s1")).toBe(false);
  });

  it("does not let teachers or students grant anything", () => {
    expect(canGrantRole(teacher, "STUDENT", "s1")).toBe(false);
    expect(canGrantRole(student, "STUDENT", null)).toBe(false);
  });
});

describe("canReview() — two-person rule", () => {
  it("blocks reviewing your own course", () => {
    expect(canReview(reviewer, "u1", "u1")).toBe(false);
    expect(canReview(superAdmin, "u1", "u1")).toBe(false);
  });
  it("allows a reviewer to review someone else's course", () => {
    expect(canReview(reviewer, "u1", "u2")).toBe(true);
  });
  it("does not let a teacher review content", () => {
    expect(canReview(teacher, "u1", "u2")).toBe(false);
  });
  it("blocks reviewing changes you submitted, even on someone else's or an ownerless course", () => {
    expect(canReview(reviewer, "u1", "u2", "u1")).toBe(false);
    expect(canReview(superAdmin, "a1", null, "a1")).toBe(false);
    expect(canReview(reviewer, "u1", null, "a1")).toBe(true);
    expect(canReview(reviewer, "u1", null)).toBe(true);
  });
});
