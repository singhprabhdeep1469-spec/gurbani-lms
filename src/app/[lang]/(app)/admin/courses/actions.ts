"use server";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/session";
import { restoreCourse, takeDownCourse, TakeDownError } from "@/server/takedown";

const back = (msg: string, filter: FormDataEntryValue | null) =>
  redirect(`/admin/courses?msg=${msg}${typeof filter === "string" && filter ? `&show=${encodeURIComponent(filter)}` : ""}`);

async function run(fn: () => Promise<void>, ok: string, filter: FormDataEntryValue | null) {
  try {
    await fn();
  } catch (e) {
    if (e instanceof TakeDownError) back(e.message, filter);
    throw e;
  }
  back(ok, filter);
}

export async function takeDown(form: FormData) {
  const user = await requirePermission("course.editAny");
  await run(() => takeDownCourse(user, String(form.get("courseId") ?? ""), String(form.get("reason") ?? ""), String(form.get("ownerMessage") ?? "")), "taken-down", form.get("show"));
}

export async function restore(form: FormData) {
  const user = await requirePermission("course.editAny");
  await run(() => restoreCourse(user, String(form.get("courseId") ?? "")), "restored", form.get("show"));
}
