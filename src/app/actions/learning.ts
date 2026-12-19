"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { GRADES, type Grade } from "@/lib/srs";
import { submitQuizAttempt } from "@/server/quiz";
import { submitReflection } from "@/server/submissions";
import { gradeCard } from "@/server/vocab";
import { deleteMyRecitation } from "@/server/audio";
import { requireUser } from "@/server/session";

const str = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function submitQuiz(form: FormData) {
  const user = await requireUser();
  await submitQuizAttempt(user.id, str(form, "blockId"), form, str(form, "timeZone"));
  refresh();
}

export async function sendReflection(form: FormData) {
  const user = await requireUser();
  await submitReflection(user.id, str(form, "blockId"), str(form, "text"), str(form, "timeZone"));
  refresh();
}

export async function gradePractice(form: FormData) {
  const user = await requireUser();
  const grade = str(form, "grade") as Grade;
  if (GRADES.includes(grade)) await gradeCard(user.id, str(form, "cardId"), grade, str(form, "timeZone"));
  redirect("/practice");
}

export async function deleteRecitation(form: FormData) {
  const user = await requireUser();
  await deleteMyRecitation(user.id, String(form.get("submissionId") ?? "")).catch(() => undefined);
  refresh();
}
