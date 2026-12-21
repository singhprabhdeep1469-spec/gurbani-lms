import type { Metadata } from "next";
import { AdminNav } from "@/components/admin-nav";
import { can, ROLES } from "@/lib/auth/rbac";
import { db } from "@/server/db";
import { requirePermission } from "@/server/session";
import { grantRole, revokeRole } from "./actions";
import { getT } from "@/i18n/server";

export const metadata: Metadata = { title: "Users and roles" };

const MESSAGES: Record<string, string> = {
  granted: "Role granted.",
  revoked: "Role removed.",
  forbidden: "You are not allowed to make that change.",
  invalid: "That request was not valid.",
  "no-sangat": "No sangat with that id.",
  "last-admin": "You cannot remove the last platform admin.",
};

export default async function AdminUsersPage({ searchParams }: PageProps<"/[lang]/admin/users">) {
  const actor = await requirePermission("user.list");
  const t = await getT();
  const { q, msg } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  const users = await db.user.findMany({
    where: query ? { email: { contains: query, mode: "insensitive" } } : undefined,
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, name: true, email: true, roles: { select: { id: true, role: true, sangatId: true } } },
  });

  return (
    <section className="space-y-6">
      <AdminNav
        current="/admin/users"
        links={[
          { href: "/admin/users", label: t.adminCourses.usersNav },
          ...(can(actor.grants, "course.editAny") ? [{ href: "/admin/courses", label: t.adminCourses.title }] : []),
        ]}
      />
      <h1 className="text-2xl font-semibold">{t.admin.usersTitle}</h1>
      {typeof msg === "string" && MESSAGES[msg] && (
        <p role="status" className="rounded-md border border-border bg-surface p-3">{MESSAGES[msg]}</p>
      )}
      <form className="flex gap-2" role="search">
        <label htmlFor="q" className="sr-only">Search by email</label>
        <input id="q" name="q" defaultValue={query} placeholder="Search by email" className="flex-1 rounded-md border border-border bg-surface px-3 py-2" />
        <button className="rounded-md border border-border px-4 py-2">Search</button>
      </form>
      <ul className="space-y-4">
        {users.map((u) => (
          <li key={u.id} className="rounded-md border border-border bg-surface p-4" data-testid="user-row">
            <p className="font-medium">{u.name || u.email} <span className="text-muted">· {u.email}</span></p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {u.roles.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm">
                  {t.roles[r.role]}{r.sangatId ? ` (${r.sangatId})` : ""}
                  {r.role !== "STUDENT" && (
                    <form action={revokeRole}>
                      <input type="hidden" name="assignmentId" value={r.id} />
                      <button className="underline" aria-label={`${t.admin.revoke} ${t.roles[r.role]} from ${u.email}`}>{t.admin.revoke}</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form action={grantRole} className="mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="userId" value={u.id} />
              <label className="text-sm">
                {t.admin.role}
                <select name="role" className="ms-2 rounded-md border border-border bg-surface px-2 py-1">
                  {ROLES.filter((r) => r !== "STUDENT").map((r) => (
                    <option key={r} value={r}>{t.roles[r]}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                {t.admin.sangat}
                <input name="sangatId" className="ms-2 rounded-md border border-border bg-surface px-2 py-1" />
              </label>
              <button className="rounded-md bg-accent px-3 py-1.5 text-accent-fg">{t.admin.grant}</button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
