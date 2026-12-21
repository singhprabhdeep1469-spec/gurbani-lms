/**
 * Seeds curriculum templates (idempotent). Run with: npx prisma db seed
 * The sample course "Mool Mantar & Japji Sahib: Pauri 1–5" is seeded in the Gurbani
 * viewer increment, because its text must come from a verified source via the importer.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { TEMPLATE_MARKER } from "../../src/lib/course-rules";
import { TEMPLATES } from "./templates";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

/** Owns templates. Uses a reserved .invalid address, so it can never receive a sign-in link. */
const SYSTEM_USER = { id: "system-curriculum", email: "curriculum@system.invalid", name: "Curriculum templates" };

async function main() {
  await db.user.upsert({ where: { id: SYSTEM_USER.id }, update: {}, create: SYSTEM_USER });

  for (const tpl of TEMPLATES) {
    if (await db.course.findUnique({ where: { slug: tpl.slug } })) {
      console.log(`exists: ${tpl.slug}`);
      continue;
    }
    await db.course.create({
      data: {
        slug: tpl.slug,
        title: { en: tpl.title },
        summary: { en: tpl.summary },
        level: tpl.level,
        isTemplate: true,
        ownerId: SYSTEM_USER.id,
        modules: {
          create: tpl.modules.map((m, i) => ({
            position: i + 1,
            title: { en: m.title },
            lessons: {
              create: [{
                position: 1,
                slug: "introduction-1",
                title: { en: `${m.title}: introduction` },
                blocks: {
                  create: [{
                    position: 1,
                    type: "TEXT",
                    contentKind: "TEACHING",
                    data: { body: { en: `${TEMPLATE_MARKER} Teacher notes: ${m.notes}\n\nReplace this text with your lesson.` } },
                  }],
                },
              }],
            },
          })),
        },
      },
    });
    console.log(`created: ${tpl.slug}`);
  }
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
