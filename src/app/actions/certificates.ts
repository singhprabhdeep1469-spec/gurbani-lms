"use server";
import { redirect } from "next/navigation";
import { CertificateError, issueCertificate, revokeCertificate } from "@/server/certificates";
import { requireUser } from "@/server/session";

export async function issueMyCertificate(form: FormData) {
  const user = await requireUser();
  const courseId = String(form.get("courseId") ?? "");
  try {
    await issueCertificate(user.id, courseId, String(form.get("name") ?? ""), form.get("public") === "on");
  } catch (e) {
    if (e instanceof CertificateError) redirect(`/certificates/${courseId}?error=${e.code}`);
    throw e;
  }
  redirect(`/certificates/${courseId}`);
}

export async function revokeCertificateAction(form: FormData) {
  const user = await requireUser();
  const courseId = String(form.get("courseId") ?? "");
  try {
    const done = await revokeCertificate(user, String(form.get("certificateId") ?? ""), String(form.get("reason") ?? ""));
    if (!done) redirect(`/teach/courses/${courseId}/certificates?msg=locked`);
  } catch (e) {
    if (e instanceof CertificateError) redirect(`/teach/courses/${courseId}/certificates?msg=invalid&detail=reason`);
    throw e;
  }
  redirect(`/teach/courses/${courseId}/certificates?msg=saved`);
}
