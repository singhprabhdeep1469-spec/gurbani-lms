"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { parseAngRange } from "@/lib/sehaj-paath";
import { completeLesson, enroll, ProgressError, recordAngs, startPaath, uncompleteLesson, unrecordAng } from "@/server/progress";
import { requireUser } from "@/server/session";

const str = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function markLessonComplete(form: FormData) {
  const user = await requireUser();
  await completeLesson(user.id, str(form, "lessonId"), { timeZone: str(form, "timeZone") });
  refresh();
}

export async function markLessonIncomplete(form: FormData) {
  const user = await requireUser();
  await uncompleteLesson(user.id, str(form, "lessonId"));
  refresh();
}

export async function enrollInCourse(form: FormData) {
  const user = await requireUser();
  await enroll(user.id, str(form, "courseId"));
  refresh();
}

// ───────────── Sehaj Paath ─────────────

export async function beginSehajPaath(form: FormData) {
  const user = await requireUser();
  const target = str(form, "targetDate");
  try {
    await startPaath(user.id, /^\d{4}-\d{2}-\d{2}$/.test(target) ? target : null);
  } catch (e) {
    if (e instanceof ProgressError) redirect("/sehaj-paath?msg=already-active");
    throw e;
  }
  redirect("/sehaj-paath");
}

export async function recordSehajAngs(form: FormData) {
  const user = await requireUser();
  const angs = parseAngRange(str(form, "angs"));
  if (!angs) redirect("/sehaj-paath?msg=invalid-range");
  await recordAngs(user.id, angs, { timeZone: str(form, "timeZone") });
  redirect("/sehaj-paath?msg=saved");
}

export async function undoSehajAng(form: FormData) {
  const user = await requireUser();
  await unrecordAng(user.id, Number(str(form, "ang")));
  redirect("/sehaj-paath?msg=saved");
}
