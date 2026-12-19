import { MAX_REFERENCE_BYTES } from "@/lib/audio";
import { bodyTooLarge, sameOrigin } from "@/server/api-guard";
import { AudioError, saveReference } from "@/server/audio";
import { getCurrentUser } from "@/server/session";

/** Teacher uploads a reference recording for a lesson they can edit. Returns { id, reciter }. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || user.needsOnboarding) return Response.json({ error: "forbidden" }, { status: 401 });
  if (bodyTooLarge(request, MAX_REFERENCE_BYTES)) return Response.json({ error: "too-large" }, { status: 413 });
  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ error: "empty" }, { status: 400 });
  try {
    const asset = await saveReference(user, String(form.get("lessonId") ?? ""), form.get("file"), String(form.get("reciter") ?? ""), form.get("rights") === "on");
    return Response.json(asset, { status: 201 });
  } catch (e) {
    if (e instanceof AudioError) return Response.json({ error: e.code }, { status: e.code === "forbidden" ? 403 : 400 });
    throw e;
  }
}
