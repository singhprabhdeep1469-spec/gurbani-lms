import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assetUrls, collectLineIds, COURSE_CACHE_PREFIX, courseCacheName, expiryFrom, isExpired, META_PATH, OFFLINE_DAYS, offlineBlockers, SHELL_CACHE, STATIC_CACHE } from "@/lib/offline";

describe("offline rules", () => {
  it("expires saved copies after the set number of days", () => {
    const saved = new Date("2026-01-01T00:00:00Z");
    const expiresAt = expiryFrom(saved).toISOString();
    expect(expiresAt).toBe("2026-01-31T00:00:00.000Z");
    expect(OFFLINE_DAYS).toBe(30);
    expect(isExpired({ expiresAt }, new Date("2026-01-30T23:59:59Z"))).toBe(false);
    expect(isExpired({ expiresAt }, new Date("2026-01-31T00:00:00Z"))).toBe(true);
  });

  it("finds Gurbani line references anywhere in block and quiz data", () => {
    const ids = collectLineIds([
      { lineIds: ["a", "b"], title: { en: "x" } },
      { referenceAudioId: "zzz", lineIds: [] },
      [{ options: [{ id: "1", text: { lineId: "c" } }, { left: { lineId: "a", wordIndex: 2 } }] }],
      null,
      "lineId",
    ]);
    expect([...ids].sort()).toEqual(["a", "b", "c"]);
  });

  it("blocks offline saving when any shown source disallows it", () => {
    expect(offlineBlockers([{ attribution: "A", allowOffline: true }])).toEqual([]);
    expect(
      offlineBlockers([
        { attribution: "B", allowOffline: false },
        { attribution: "A", allowOffline: true },
        { attribution: "B", allowOffline: false },
        { attribution: "C", allowOffline: false },
      ]),
    ).toEqual(["B", "C"]);
  });

  it("extracts same-origin build assets from HTML", () => {
    const html = `<link rel="stylesheet" href="/_next/static/css/app-1a2b.css"><script src="/_next/static/chunks/main-9f.js" async></script>
      <script>self.__next_f.push([1,"/_next/static/chunks/page-3c.js"])</script><img src="https://cdn.example.com/_next/static/x.js">`;
    expect(assetUrls(html)).toEqual(["/_next/static/css/app-1a2b.css", "/_next/static/chunks/main-9f.js", "/_next/static/chunks/page-3c.js", "/_next/static/x.js"]);
  });

  it("keeps the service worker's names in step with the app", () => {
    const sw = readFileSync("public/sw.js", "utf8");
    expect(sw).toContain(`const COURSE_CACHE_PREFIX = "${COURSE_CACHE_PREFIX}"`);
    expect(sw).toContain(`const STATIC_CACHE = "${STATIC_CACHE}"`);
    expect(sw).toContain(`const SHELL_CACHE = "${SHELL_CACHE}"`);
    expect(sw).toContain(`const META_PATH = "${META_PATH}"`);
    const offline = readFileSync("public/offline.html", "utf8");
    expect(offline).toContain(`"${COURSE_CACHE_PREFIX}"`);
    expect(offline).toContain(`"${META_PATH}"`);
    expect(courseCacheName("japji")).toBe("gl-course:japji");
  });
});
