import { describe, expect, it } from "vitest";
import { chooseLocale, localeFromCookieHeader } from "@/i18n";
import { magicLinkEmail } from "@/lib/emails";

const url = "https://example.test/api/auth/magic-link/verify?token=abc";

describe("choosing a language outside a page", () => {
  it("reads the lang cookie from a Cookie header", () => {
    expect(localeFromCookieHeader("a=1; lang=pa; b=2")).toBe("pa");
    expect(localeFromCookieHeader("lang=en")).toBe("en");
    expect(localeFromCookieHeader("xlang=pa")).toBeNull();
    expect(localeFromCookieHeader("lang=fr")).toBeNull();
    expect(localeFromCookieHeader("lang=%E0%A4")).toBeNull(); // malformed: ignored, not thrown
    expect(localeFromCookieHeader(null)).toBeNull();
  });

  it("prefers this device's choice, then the account's, then the browser's", () => {
    expect(chooseLocale({ cookie: "lang=en", stored: "pa", acceptLanguage: "pa-IN" })).toBe("en");
    expect(chooseLocale({ cookie: "", stored: "pa", acceptLanguage: "en-GB" })).toBe("pa");
    expect(chooseLocale({ stored: "xx", acceptLanguage: "pa-IN,pa;q=0.9" })).toBe("pa");
    expect(chooseLocale({})).toBe("en");
  });
});

describe("sign-in email", () => {
  it("is plain English for English", () => {
    const m = magicLinkEmail("en", url, 15);
    expect(m.subject).toBe("Your sign-in link");
    expect(m.text).toContain("expires in 15 minutes");
    expect(m.text).not.toMatch(/[\u0A00-\u0A7F]/);
  });

  it("is in Punjabi with an English copy underneath, and the link once, first", () => {
    const m = magicLinkEmail("pa", url, 15);
    expect(m.subject).toBe("ਤੁਹਾਡਾ ਸਾਈਨ-ਇਨ ਲਿੰਕ");
    expect(m.text.split(url)).toHaveLength(2);
    const [before, after] = m.text.split(url);
    expect(before).toContain("15 ਮਿੰਟਾਂ");
    expect(after).toContain("expires in 15 minutes");
    expect(m.text.match(/https?:\/\/\S+/)?.[0]).toBe(url);
  });
});
