/**
 * Bootstrap or repair roles from the command line (e.g. the first platform admin):
 *   npm run role:grant -- you@example.org SUPER_ADMIN
 * The user must have signed in at least once.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { ROLES } from "../src/lib/auth/rbac";

async function main() {
  const [email, role, sangatId] = process.argv.slice(2);
  if (!email || !role || !(ROLES as readonly string[]).includes(role)) {
    console.error(`Usage: npm run role:grant -- <email> <${ROLES.join("|")}> [sangatId]`);
    process.exit(1);
  }
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No user with email ${email}. Sign in once first.`);
    process.exit(1);
  }
  const r = role as (typeof ROLES)[number];
  const exists = await db.roleAssignment.findFirst({ where: { userId: user.id, role: r, sangatId: sangatId ?? null } });
  if (!exists) {
    await db.roleAssignment.create({ data: { userId: user.id, role: r, sangatId: sangatId ?? null } });
    await db.auditLog.create({ data: { action: "role.grant.cli", entity: "user", entityId: user.id, meta: { role } } });
  }
  console.log(`${email} now has ${role}${sangatId ? ` in ${sangatId}` : ""}`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
