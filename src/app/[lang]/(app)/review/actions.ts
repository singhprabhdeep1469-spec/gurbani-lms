"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { canDecideReview } from "@/lib/course-rules";
import { openSubmitterId } from "@/server/courses";
import { CATALOG_TAG, courseTag } from "@/server/catalog";
import { db } from "@/server/db";
import { notifyCourseOwner } from "@/server/notify";
import { requirePermission } from "@/server/session";

async function decide(form: FormData, approve: boolean) {
  const user = await requirePermission("course.review");
  const courseId = String(form.get("courseId") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  const course = await db.course.findUnique({ where: { id: courseId } });
  // Two-person rule is enforced here, not only in the UI.
  if (!course || !canDecideReview(user.grants, user.id, course, await openSubmitterId(courseId))) redirect("/review?msg=locked");
  if (!approve && !notes) redirect(`/review/${courseId}?msg=notes-required`);

  const now = new Date();
  const open = await db.reviewRequest.findFirst({ where: { courseId, decidedAt: null }, orderBy: { createdAt: "desc" } });
  await db.$transaction([
    db.course.update({
      where: { id: courseId },
      data: approve ? { status: "PUBLISHED", publishedAt: now } : { status: "DRAFT" },
    }),
    open
      ? db.reviewRequest.update({
          where: { id: open.id },
          data: { reviewerId: user.id, decision: approve ? "PUBLISHED" : "DRAFT", notes: notes || null, decidedAt: now },
        })
      : db.reviewRequest.create({
          data: { courseId, submittedById: course.ownerId, reviewerId: user.id, decision: approve ? "PUBLISHED" : "DRAFT", notes: notes || null, decidedAt: now },
        }),
    db.auditLog.create({
      data: { actorId: user.id, action: approve ? "course.approve" : "course.requestChanges", entity: "course", entityId: courseId, meta: { notes } },
    }),
  ]);
  if (approve) {
    updateTag(CATALOG_TAG);
    updateTag(courseTag(courseId));
  }
  notifyCourseOwner(approve ? "approved" : "changes", courseId, user.id, notes);
  redirect(`/review?msg=${approve ? "approved" : "changes-requested"}`);
}

export async function approveCourse(form: FormData) {
  await decide(form, true);
}

export async function requestChanges(form: FormData) {
  await decide(form, false);
}
