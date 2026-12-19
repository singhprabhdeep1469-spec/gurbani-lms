/*
 * Gurbani Vidya service worker. Hand-written and deliberately small.
 *
 * - Pages: always network first. Only when the network fails do we serve a course the
 *   learner explicitly saved (and that has not expired), or the offline page.
 * - Build assets (/_next/static, hashed, immutable): cache first, trimmed to a fixed size.
 * - Nothing else is cached here. Saving a course is done by the page (src/lib/offline-client.ts),
 *   which only stores what /api/offline/courses/[slug] allows under source licences.
 *
 * Keep the names below in step with src/lib/offline.ts.
 */
const COURSE_CACHE_PREFIX = "gl-course:";
const STATIC_CACHE = "gl-static-v1";
const SHELL_CACHE = "gl-shell-v1";
const META_PATH = "/__offline/meta.json";
const OFFLINE_PAGE = "/offline.html";
const SHELL = [OFFLINE_PAGE, "/fonts/noto-sans-gurmukhi.woff2", "/icons/icon.svg"];
const STATIC_MAX_ENTRIES = 200;
const KNOWN = new Set([STATIC_CACHE, SHELL_CACHE]);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("gl-") && !name.startsWith(COURSE_CACHE_PREFIX) && !KNOWN.has(name)) await caches.delete(name);
      }
      await purgeExpired();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "purge-expired") event.waitUntil(purgeExpired());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirstStatic(request));
  } else if (url.pathname.startsWith("/api/audio/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(networkThenSaved(request));
  }
  // Everything else (RSC payloads, API calls, server actions) goes straight to the network.
  // When offline, Next.js falls back to a full page load, which the navigate branch handles.
});

async function networkFirstPage(request) {
  try {
    return await fetch(request);
  } catch {
    return (await fromSavedCourses(request)) || (await caches.match(OFFLINE_PAGE, { cacheName: SHELL_CACHE })) || Response.error();
  }
}

async function networkThenSaved(request) {
  try {
    return await fetch(request);
  } catch {
    return (await fromSavedCourses(request)) || (await caches.match(request, { cacheName: SHELL_CACHE })) || Response.error();
  }
}

async function cacheFirstStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    trim(cache);
  }
  return response;
}

async function trim(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - STATIC_MAX_ENTRIES))) await cache.delete(key);
}

async function fromSavedCourses(request) {
  const now = Date.now();
  for (const name of await caches.keys()) {
    if (!name.startsWith(COURSE_CACHE_PREFIX)) continue;
    const cache = await caches.open(name);
    const meta = await readMeta(cache);
    if (!meta || Date.parse(meta.expiresAt) <= now) {
      await caches.delete(name);
      continue;
    }
    const hit = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
  }
  return null;
}

async function readMeta(cache) {
  const res = await cache.match(META_PATH);
  if (!res) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function purgeExpired() {
  const now = Date.now();
  for (const name of await caches.keys()) {
    if (!name.startsWith(COURSE_CACHE_PREFIX)) continue;
    const meta = await readMeta(await caches.open(name));
    if (!meta || Date.parse(meta.expiresAt) <= now) await caches.delete(name);
  }
}
