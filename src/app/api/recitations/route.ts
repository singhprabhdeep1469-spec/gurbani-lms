import { MAX_RECORDING_BYTES } from "@/lib/audio";
import { bodyTooLarge, sameOrigin } from "@/server/api-guard";
import { AudioError, saveRecitation } from "@/server/audio";
import { getCurrentUser } from "@/server/session";

/** A learner sends a recording to their teacher. multipart: file, blockId, consent?, timeZone? */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || user.needsOnboarding) return Response.json({ error: "forbidden" }, { status: 401 });
  if (bodyTooLarge(request, MAX_RECORDING_BYTES)) return Response.json({ error: "too-large" }, { status: 413 });
  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ error: "empty" }, { status: 400 });
  try {
    await saveRecitation(user.id, String(form.get("blockId") ?? ""), form.get("file"), form.get("consent") === "on", String(form.get("timeZone") ?? "") || null);
    return Response.json({ ok: true }, { status: 201 });
  } catch (e) {
    if (e instanceof AudioError) {
      const status = e.code === "not-found" ? 404 : e.code === "too-many" ? 429 : e.code === "too-large" ? 413 : 400;
      return Response.json({ error: e.code }, { status });
    }
    throw e;
  }
}
