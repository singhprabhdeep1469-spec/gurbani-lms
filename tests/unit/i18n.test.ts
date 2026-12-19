import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en";
import pa from "@/i18n/messages/pa";
import { getMessages, isLocale, negotiateLocale, LOCALES, LOCALE_META } from "@/i18n";

type Tree = { [k: string]: string | Tree };

function leaves(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === "string" ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v, `${prefix}${k}.`),
  );
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("Punjabi interface text", () => {
  const enMap = new Map(leaves(en as unknown as Tree));
  const paLeaves = leaves(pa as unknown as Tree);

  it("only uses keys that exist in English", () => {
    for (const [key] of paLeaves) expect(enMap.has(key), key).toBe(true);
  });

  it("keeps every {placeholder} identical", () => {
    for (const [key, value] of paLeaves) expect(placeholders(value), key).toEqual(placeholders(enMap.get(key)!));
  });

  it("has no empty strings", () => {
    for (const [key, value] of paLeaves) expect(value.trim(), key).not.toBe("");
  });

  it("falls back to English for anything missing", () => {
    const merged = getMessages("pa");
    expect(leaves(merged as unknown as Tree).length).toBe(enMap.size);
    expect(merged.nav.home).toBe("ਮੁੱਖ ਪੰਨਾ");
  });

  it("covers most of the interface", () => {
    expect(paLeaves.length / enMap.size).toBeGreaterThan(0.9);
  });
});

describe("locale helpers", () => {
  it("recognises supported locales only", () => {
    expect(LOCALES.every(isLocale)).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale("")).toBe(false);
  });

  it("negotiates from Accept-Language", () => {
    expect(negotiateLocale("pa-IN,pa;q=0.9,en;q=0.8")).toBe("pa");
    expect(negotiateLocale("en-GB,en;q=0.9")).toBe("en");
    expect(negotiateLocale(null)).toBe("en");
    // Shahmukhi readers are not served Gurmukhi by default.
    expect(negotiateLocale("pa-Arab-PK")).toBe("en");
    expect(negotiateLocale("pa-PK,en;q=0.5")).toBe("en");
    expect(negotiateLocale("pa-Arab,pa-Guru;q=0.8")).toBe("pa");
  });

  it("records direction for every locale", () => {
    for (const l of LOCALES) expect(["ltr", "rtl"]).toContain(LOCALE_META[l].dir);
  });
});
