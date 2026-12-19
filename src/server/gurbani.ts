import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "./db";

export const GURBANI_TAG = "gurbani";

/**
 * Sourced lines for display. Only lines, transliterations and translations whose
 * source licence is VERIFIED_ALLOWED are returned — anything else is simply absent.
 */
export async function getLinesForDisplay(lineIds: string[]) {
  "use cache";
  cacheTag(GURBANI_TAG);
  cacheLife("days");
  if (lineIds.length === 0) return [];
  const verified = { licenseStatus: "VERIFIED_ALLOWED" as const };
  const sourceSelect = { select: { attribution: true, author: true, provider: true } };
  return db.gurbaniLine.findMany({
    where: { id: { in: lineIds }, source: verified },
    select: {
      id: true,
      ang: true,
      lineNo: true,
      gurmukhi: true,
      source: sourceSelect,
      transliterations: { where: { source: verified }, select: { script: true, text: true, source: sourceSelect } },
      translations: { where: { source: verified }, select: { language: true, text: true, source: sourceSelect } },
    },
  });
}
export type DisplayLine = Awaited<ReturnType<typeof getLinesForDisplay>>[number];
