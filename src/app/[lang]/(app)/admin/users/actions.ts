"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canGrantRole, ROLES } from "@/lib/auth/rbac";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";

const grantSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(ROLES as [string, ...string[]]),
  sangatId: z.string().trim().optional().transform((v) => (v ? v : null)),
});

export async function grantRole(form: FormData) {
  const actor = await requireUser();
  const parsed = grantSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/admin/users?msg=invalid");
  const { userId, sangatId } = parsed.data;
  const role = parsed.data.role as (typeof ROLES)[number];
  if (!canGrantRole(actor.grants, role, sangatId)) redirect("/admin/users?msg=forbidden");
  if (sangatId && !(await db.sangat.findUnique({ where: { id: sangatId } }))) {
    redirect("/admin/users?msg=no-sangat");
  }

  const existing = await db.roleAssignment.findFirst({ where: { userId, role, sangatId } });
  if (!existing) {
    await db.$transaction([
      db.roleAssignment.create({ data: { userId, role, sangatId, grantedById: actor.id } }),
      db.auditLog.create({
        data: { actorId: actor.id, action: "role.grant", entity: "user", entityId: userId, meta: { role, sangatId } },
      }),
    ]);
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?msg=granted");
}

export async function revokeRole(form: FormData) {
  const actor = await requireUser();
  const id = String(form.get("assignmentId") ?? "");
  const assignment = await db.roleAssignment.findUnique({ where: { id } });
  if (!assignment) redirect("/admin/users?msg=invalid");
  if (assignment.role === "STUDENT") redirect("/admin/users?msg=forbidden"); // everyone keeps STUDENT
  if (!canGrantRole(actor.grants, assignment.role, assignment.sangatId)) redirect("/admin/users?msg=forbidden");
  if (assignment.role === "SUPER_ADMIN" && (await db.roleAssignment.count({ where: { role: "SUPER_ADMIN" } })) <= 1) {
    redirect("/admin/users?msg=last-admin");
  }
  await db.$transaction([
    db.roleAssignment.delete({ where: { id } }),
    db.auditLog.create({
      data: {
        actorId: actor.id, action: "role.revoke", entity: "user", entityId: assignment.userId,
        meta: { role: assignment.role, sangatId: assignment.sangatId },
      },
    }),
  ]);
  revalidatePath("/admin/users");
  redirect("/admin/users?msg=revoked");
}
