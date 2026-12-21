import { offlinePlan } from "@/server/offline";

/** GET: the list of URLs a device may store for this course, or why it may not. */
export async function GET(_request: Request, { params }: RouteContext<"/api/offline/courses/[slug]">) {
  const { slug } = await params;
  const plan = await offlinePlan(slug);
  if (!plan) return Response.json({ error: "not-found" }, { status: 404 });
  return Response.json(plan, { headers: { "Cache-Control": "no-store" } });
}
