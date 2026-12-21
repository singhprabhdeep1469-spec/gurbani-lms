/**
 * Browser-only helpers for the PWA: saving courses to the Cache API and the
 * IndexedDB outbox of progress made while offline. No Gurbani is generated here;
 * pages are stored exactly as the server rendered them.
 */
import { assetUrls, COURSE_CACHE_PREFIX, courseCacheName, expiryFrom, isExpired, META_PATH, STATIC_CACHE, type OfflineMeta } from "./offline";

export const offlineSupported = () =>
  typeof window !== "undefined" && "caches" in window && "serviceWorker" in navigator && "indexedDB" in window;

// ───────────── Saved courses ─────────────

export type SaveResult = { ok: true; meta: OfflineMeta } | { ok: false; reason: "licence"; sources: string[] } | { ok: false; reason: "failed" };

export async function saveCourse(slug: string, title: string, onProgress?: (done: number, total: number) => void): Promise<SaveResult> {
  const planRes = await fetch(`/api/offline/courses/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (!planRes.ok) return { ok: false, reason: "failed" };
  const plan = (await planRes.json()) as { ok: true; urls: string[] } | { ok: false; reason: "licence"; sources: string[] };
  if (!plan.ok) return plan;

  // Fetch everything first, then swap in a fresh cache, so a failed save never leaves half a course.
  const pages: [string, Response][] = [];
  const assets = new Set<string>();
  let done = 0;
  try {
    for (const url of plan.urls) {
      const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      if ((res.headers.get("content-type") ?? "").includes("text/html")) {
        assetUrls(await res.clone().text()).forEach((a) => assets.add(a));
      }
      pages.push([url, res]);
      onProgress?.(++done, plan.urls.length);
    }
    const staticCache = await caches.open(STATIC_CACHE);
    for (const a of assets) {
      if (await staticCache.match(a)) continue;
      const res = await fetch(a);
      if (res.ok) await staticCache.put(a, res);
    }
  } catch {
    return { ok: false, reason: "failed" };
  }

  const now = new Date();
  const meta: OfflineMeta = { slug, title, savedAt: now.toISOString(), expiresAt: expiryFrom(now).toISOString(), urls: plan.urls };
  const name = courseCacheName(slug);
  await caches.delete(name);
  const cache = await caches.open(name);
  for (const [url, res] of pages) await cache.put(url, res);
  await cache.put(META_PATH, new Response(JSON.stringify(meta), { headers: { "content-type": "application/json" } }));
  return { ok: true, meta };
}

export async function savedCourse(slug: string): Promise<OfflineMeta | null> {
  if (!offlineSupported() || !(await caches.has(courseCacheName(slug)))) return null;
  const res = await (await caches.open(courseCacheName(slug))).match(META_PATH);
  const meta = res ? ((await res.json().catch(() => null)) as OfflineMeta | null) : null;
  if (!meta || isExpired(meta)) {
    await caches.delete(courseCacheName(slug));
    return null;
  }
  return meta;
}

export const removeCourse = (slug: string) => caches.delete(courseCacheName(slug));

const PRUNE_KEY = "gl-offline-pruned-at";
const PRUNE_EVERY_MS = 60 * 60 * 1000;

/**
 * Remove saved copies the server no longer allows: the course was taken down or unpublished
 * (404), or a source's licence no longer permits offline storage. Runs at most hourly, online only.
 */
export async function pruneSavedCourses(force = false) {
  if (!("caches" in window) || !navigator.onLine) return;
  const last = Number(localStorage.getItem(PRUNE_KEY) ?? 0);
  if (!force && Date.now() - last < PRUNE_EVERY_MS) return;
  localStorage.setItem(PRUNE_KEY, String(Date.now()));
  for (const name of await caches.keys()) {
    if (!name.startsWith(COURSE_CACHE_PREFIX)) continue;
    const slug = name.slice(COURSE_CACHE_PREFIX.length);
    try {
      const res = await fetch(`/api/offline/courses/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (res.status === 404 || (res.ok && !((await res.json()) as { ok: boolean }).ok)) await caches.delete(name);
    } catch {
      /* offline or server trouble: try again later */
    }
  }
}

/** Remove every saved course and build asset (sign-out, account change). */
export async function clearSavedCourses() {
  if (!("caches" in window)) return;
  for (const name of await caches.keys()) {
    if (name.startsWith(COURSE_CACHE_PREFIX) || name === STATIC_CACHE) await caches.delete(name);
  }
}

// ───────────── Progress outbox ─────────────

/** `owner` is an opaque per-account key, so one person's queued progress is never sent as another's. */
export type OutboxOp = { clientOpId: string; owner: string; at: string } & (
  | { type: "lesson.complete"; lessonId: string; timeZone?: string }
  | { type: "lesson.uncomplete"; lessonId: string }
);

const DB_NAME = "gurbani-vidya";
const STORE = "outbox";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "clientOpId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const outboxAll = () => withStore<OutboxOp[]>("readonly", (s) => s.getAll() as IDBRequest<OutboxOp[]>);
export const outboxAdd = (op: OutboxOp) => withStore("readwrite", (s) => s.put(op));
const outboxDelete = (id: string) => withStore("readwrite", (s) => s.delete(id));
export const outboxClear = () => withStore("readwrite", (s) => s.clear());

/** Drop queued ops that belong to anyone other than `owner`. */
export async function outboxKeepOnly(owner: string) {
  for (const op of await outboxAll()) if (op.owner !== owner) await outboxDelete(op.clientOpId);
}

/** Time-prefixed so ops sort in the order they happened. */
export function newOpId() {
  const rand = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return `${Date.now().toString(36).padStart(10, "0")}-${rand}`;
}

/** Fired on window after queued progress has all been sent. */
export const OUTBOX_SYNCED = "gl-outbox-synced";

let flushing: Promise<number> | null = null;

const mine = async (owner: string) => (await outboxAll()).filter((o) => o.owner === owner).sort((a, b) => a.clientOpId.localeCompare(b.clientOpId));

/** Send this account's queued progress. Resolves to the number of its ops still waiting. */
export function flushOutbox(owner: string): Promise<number> {
  flushing ??= (async () => {
    try {
      const ops = await mine(owner);
      if (!ops.length || !navigator.onLine) return ops.length;
      const res = await fetch("/api/progress", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ops: ops.slice(0, 100).map(({ owner: _owner, ...op }) => op) }),
      });
      if (!res.ok) return ops.length; // signed out or server trouble: keep and retry later
      const { results } = (await res.json()) as { results: { clientOpId: string; ok: boolean }[] };
      // Ops the server rejected (e.g. the lesson was unpublished) can never succeed: drop them too.
      for (const r of results) await outboxDelete(r.clientOpId);
      const left = (await mine(owner)).length;
      if (left === 0) window.dispatchEvent(new Event(OUTBOX_SYNCED));
      return left;
    } catch {
      return (await mine(owner).catch(() => [])).length;
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}
