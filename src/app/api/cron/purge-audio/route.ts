import { timingSafeEqual } from "node:crypto";
import { purgeAudio } from "@/server/audio";

/**
 * Daily retention job: deletes expired learner recordings and unused reference uploads.
 * Call with `Authorization: Bearer $CRON_SECRET` (e.g. a Vercel cron or any scheduler).
 * `npm run audio:purge` does the same from a shell.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await purgeAudio());
}

export const GET = POST; // Vercel cron sends GET
