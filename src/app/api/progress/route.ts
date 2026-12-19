import { z } from "zod";
import { auth } from "@/server/auth";
import { completeLesson, ProgressError, recordAngs, uncompleteLesson } from "@/server/progress";

/**
 * Batch progress sync for the offline outbox (PWA). Every op is idempotent, so the
 * client can retry a batch safely. Each op reports its own result.
 *
 * POST { ops: [{ clientOpId, type, lessonId?, ang?, at, timeZone? }] }
 */
const op = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lesson.complete"), lessonId: z.string().min(1) }),
  z.object({ type: z.literal("lesson.uncomplete"), lessonId: z.string().min(1) }),
  z.object({ type: z.literal("ang.read"), ang: z.number().int() }),
]).and(z.object({
  clientOpId: z.string().min(1).max(100),
  at: z.coerce.date(),
  timeZone: z.string().max(64).optional(),
}));
const body = z.object({ ops: z.array(op).min(1).max(100) });

const MAX_AGE_MS = 30 * 86_400_000;

export async function POST(request: Request) {
  // Same-origin only (defence in depth on top of SameSite cookies).
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  const userId = session.user.id;
  const now = Date.now();
  const results = [];
  for (const o of parsed.data.ops) {
    // Offline ops may be late, but not from the future or very old.
    const t = o.at.getTime();
    const at = t > now + 5 * 60_000 || t < now - MAX_AGE_MS ? new Date(now) : o.at;
    try {
      if (o.type === "lesson.complete") await completeLesson(userId, o.lessonId, { at, timeZone: o.timeZone, clientOpId: o.clientOpId });
      else if (o.type === "lesson.uncomplete") await uncompleteLesson(userId, o.lessonId);
      else await recordAngs(userId, [o.ang], { at, timeZone: o.timeZone });
      results.push({ clientOpId: o.clientOpId, ok: true });
    } catch (e) {
      if (!(e instanceof ProgressError)) throw e;
      results.push({ clientOpId: o.clientOpId, ok: false, error: e.message });
    }
  }
  return Response.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
