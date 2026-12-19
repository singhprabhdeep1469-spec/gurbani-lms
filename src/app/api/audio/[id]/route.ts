import { parseRange } from "@/lib/audio";
import { audioForRequest } from "@/server/audio";
import { getCurrentUser } from "@/server/session";
import { storage } from "@/server/storage";

/** Streams a recording to someone allowed to hear it. Supports Range (needed by Safari). */
export async function GET(request: Request, ctx: RouteContext<"/api/audio/[id]">) {
  const { id } = await ctx.params;
  const found = await audioForRequest(await getCurrentUser(), id);
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!found) return notFound();
  const bytes = await storage().get(found.asset.storageKey);
  if (!bytes) return notFound();

  const headers: Record<string, string> = {
    "Content-Type": found.asset.mimeType,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
    // Reference audio never changes for an id, so published clips cache well (low bandwidth, offline later).
    "Cache-Control": found.isPublic ? "public, max-age=86400" : "private, no-store",
  };
  const range = parseRange(request.headers.get("range"), bytes.length);
  if (range === "unsatisfiable") {
    return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${bytes.length}` } });
  }
  if (range) {
    const part = bytes.subarray(range.start, range.end + 1);
    return new Response(Buffer.from(part), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${range.start}-${range.end}/${bytes.length}`, "Content-Length": String(part.length) },
    });
  }
  return new Response(Buffer.from(bytes), { headers: { ...headers, "Content-Length": String(bytes.length) } });
}
