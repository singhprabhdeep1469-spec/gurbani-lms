/**
 * Offline (PWA) rules shared by the server, the page and the service worker's tests.
 *
 * Only courses a learner explicitly saves are stored on the device, and only when every
 * source shown in them allows offline storage (ContentSource.allowOffline). Saved copies
 * expire so licence changes and corrections reach learners.
 */
export const OFFLINE_DAYS = 30;
export const COURSE_CACHE_PREFIX = "gl-course:";
export const STATIC_CACHE = "gl-static-v1";
export const SHELL_CACHE = "gl-shell-v1";
export const META_PATH = "/__offline/meta.json";

export const courseCacheName = (slug: string) => `${COURSE_CACHE_PREFIX}${slug}`;

export type OfflineMeta = { slug: string; title: string; savedAt: string; expiresAt: string; urls: string[] };

export function expiryFrom(savedAt: Date, days = OFFLINE_DAYS) {
  return new Date(savedAt.getTime() + days * 86_400_000);
}

export const isExpired = (meta: Pick<OfflineMeta, "expiresAt">, now = new Date()) => new Date(meta.expiresAt).getTime() <= now.getTime();

/** Every `lineId` / `lineIds` value anywhere in block or question JSON. */
export function collectLineIds(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => collectLineIds(v, into));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "lineId" && typeof v === "string") into.add(v);
      else if (k === "lineIds" && Array.isArray(v)) v.forEach((id) => typeof id === "string" && into.add(id));
      else collectLineIds(v, into);
    }
  }
  return into;
}

export type SourceForOffline = { attribution: string; allowOffline: boolean };

/** Attributions of shown sources that do not allow offline storage (deduplicated, sorted). */
export function offlineBlockers(sources: SourceForOffline[]): string[] {
  return [...new Set(sources.filter((s) => !s.allowOffline).map((s) => s.attribution))].sort();
}

/** Same-origin build assets referenced by an HTML page, so they can be cached with it. */
export function assetUrls(html: string): string[] {
  return [...new Set([...html.matchAll(/\/_next\/static\/[A-Za-z0-9_\-./~%]+/g)].map((m) => m[0]))];
}
