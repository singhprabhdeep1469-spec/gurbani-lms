import "server-only";
import { collectLineIds, offlineBlockers } from "@/lib/offline";
import { getPublishedCourse } from "./catalog";
import { db } from "./db";

export type OfflinePlan =
  | { ok: true; slug: string; title: unknown; urls: string[] }
  | { ok: false; reason: "licence"; sources: string[] };

/**
 * What a learner's device may store for a published course. Mirrors what the pages show:
 * only VERIFIED_ALLOWED sources are displayed, and each of those must also allow offline use.
 */
export async function offlinePlan(slug: string): Promise<OfflinePlan | null> {
  const course = await getPublishedCourse(slug);
  if (!course) return null;
  const lessons = course.modules.flatMap((m) => m.lessons);
  const blocks = lessons.flatMap((l) => l.blocks);

  const questions = await db.quizQuestion.findMany({
    where: { blockId: { in: blocks.filter((b) => b.type === "QUIZ").map((b) => b.id) } },
    select: { prompt: true, options: true },
  });
  const lineIds = [...collectLineIds([blocks.map((b) => b.data), questions])];

  const verified = { licenseStatus: "VERIFIED_ALLOWED" as const };
  const src = { select: { attribution: true, allowOffline: true } };
  const lines = lineIds.length
    ? await db.gurbaniLine.findMany({
        where: { id: { in: lineIds }, source: verified },
        select: {
          source: src,
          transliterations: { where: { source: verified }, select: { source: src } },
          translations: { where: { source: verified }, select: { source: src } },
        },
      })
    : [];
  const sources = lines.flatMap((l) => [l.source, ...l.transliterations.map((x) => x.source), ...l.translations.map((x) => x.source)]);
  const blocked = offlineBlockers(sources);
  if (blocked.length) return { ok: false, reason: "licence", sources: blocked };

  const audio = blocks.flatMap((b) => {
    const id = (b.data as { referenceAudioId?: unknown }).referenceAudioId;
    return b.type === "RECITATION" && typeof id === "string" ? [`/api/audio/${id}`] : [];
  });
  const urls = [`/courses/${course.slug}`, ...lessons.map((l) => `/courses/${course.slug}/${l.id}`), ...audio, "/fonts/noto-sans-gurmukhi.woff2"];
  return { ok: true, slug: course.slug, title: course.title, urls };
}
