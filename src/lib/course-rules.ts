import type { ContentStatus } from "@/generated/prisma/enums";
import { can, canReview, type RoleGrant } from "./auth/rbac";

export interface CourseRef {
  /** Null when the author's account was deleted; then only `course.editAny` may change it. */
  ownerId: string | null;
  status: ContentStatus;
  isTemplate: boolean;
}

/** May this user change the course's content right now? Only drafts are editable. */
export function canEditCourse(grants: readonly RoleGrant[], userId: string, course: CourseRef): boolean {
  if (course.status !== "DRAFT") return false;
  if (course.isTemplate) return can(grants, "course.editAny");
  return can(grants, "course.editAny") || (can(grants, "course.editOwn") && course.ownerId === userId);
}

export function canSubmitForReview(grants: readonly RoleGrant[], userId: string, course: CourseRef): boolean {
  return !course.isTemplate && canEditCourse(grants, userId, course);
}

/** `submittedById`: who sent the open review request (from `openSubmitterId`). */
export function canDecideReview(grants: readonly RoleGrant[], userId: string, course: CourseRef, submittedById: string | null = null): boolean {
  return course.status === "IN_REVIEW" && canReview(grants, userId, course.ownerId, submittedById);
}

/** Move a published course back to draft to change it (it is hidden until re-approved). */
export function canRevise(grants: readonly RoleGrant[], userId: string, course: CourseRef): boolean {
  if (course.status !== "PUBLISHED") return false;
  return can(grants, "course.editAny") || (can(grants, "course.editOwn") && course.ownerId === userId);
}

/** Placeholder text in curriculum templates; must be replaced before review. */
export const TEMPLATE_MARKER = "[TEMPLATE]";

export interface CourseOutline {
  modules: { lessons: { blocks: { type: string; data: unknown; questions?: unknown[] }[] }[] }[];
}

/** Structural checks before a course can go to reviewers. Returns problems (empty = ready). */
export function reviewReadinessProblems(course: CourseOutline): string[] {
  const problems: string[] = [];
  if (course.modules.length === 0) problems.push("Add at least one module.");
  course.modules.forEach((m, mi) => {
    if (m.lessons.length === 0) problems.push(`Module ${mi + 1} has no lessons.`);
    m.lessons.forEach((l, li) => {
      if (l.blocks.length === 0) problems.push(`Module ${mi + 1}, lesson ${li + 1} has no content.`);
      if (l.blocks.some((b) => b.type === "QUIZ" && !b.questions?.length)) {
        problems.push(`Module ${mi + 1}, lesson ${li + 1} has a quiz with no questions.`);
      }
      if (l.blocks.some((b) => JSON.stringify(b.data).includes(TEMPLATE_MARKER))) {
        problems.push(`Module ${mi + 1}, lesson ${li + 1} still has template notes to replace.`);
      }
    });
  });
  return problems;
}
