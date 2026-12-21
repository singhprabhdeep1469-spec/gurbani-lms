import { describe, expect, it } from "vitest";
import { chooseLocale, localeFromCookieHeader } from "@/i18n";
import { magicLinkEmail, ownerNoticeEmail } from "@/lib/emails";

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

describe("emails to course owners", () => {
  const titles = { en: "Japji Sahib basics", pa: "ਜਪੁਜੀ ਸਾਹਿਬ ਮੁੱਢਲੀ ਜਾਣਕਾਰੀ" } as Record<string, string>;
  const opts = { courseTitle: (l: string) => titles[l], url: "https://example.test/teach/courses/c1" };

  it("includes the reviewer's notes exactly as written, and the course link", () => {
    const notes = "Please check Ang 2, line 3.\nThe meaning of “hukam” needs a source.";
    const mail = ownerNoticeEmail("changes", "en", { ...opts, message: notes });
    expect(mail.subject).toBe("Changes requested: Japji Sahib basics");
    expect(mail.text).toContain(`Notes from the reviewer:\n${notes}\n`);
    expect(mail.text).toContain(opts.url);
    expect(mail.text).not.toContain("—"); // no second copy for English
  });

  it("approval without notes has no notes heading", () => {
    const mail = ownerNoticeEmail("approved", "en", { ...opts, message: "  " });
    expect(mail.subject).toBe("Your course is published: Japji Sahib basics");
    expect(mail.text).not.toContain("Notes from the reviewer");
  });

  it("a take-down says whether the admin wrote a message", () => {
    expect(ownerNoticeEmail("takenDown", "en", opts).text).toContain("The admin did not add a message.");
    const mail = ownerNoticeEmail("takenDown", "en", { ...opts, message: "Lesson 2 attribution is wrong." });
    expect(mail.text).toContain("Message from the admin:\nLesson 2 attribution is wrong.");
    expect(mail.text).not.toContain("did not add a message");
  });

  it("Punjabi emails use the Punjabi title, then repeat the main line in English; the message appears once", () => {
    const mail = ownerNoticeEmail("takenDown", "pa", { ...opts, message: "ਸੁਨੇਹਾ" });
    expect(mail.subject).toBe("ਤੁਹਾਡਾ ਕੋਰਸ ਹਟਾ ਦਿੱਤਾ ਗਿਆ: ਜਪੁਜੀ ਸਾਹਿਬ ਮੁੱਢਲੀ ਜਾਣਕਾਰੀ");
    expect(mail.text).toContain("Your course was taken down: Japji Sahib basics");
    expect(mail.text.split("ਸੁਨੇਹਾ\n").length).toBe(2);
    expect(mail.text.split(opts.url).length).toBe(2);
  });

  it("put-back emails have no message section", () => {
    const mail = ownerNoticeEmail("restored", "en", { ...opts, message: "ignored" });
    expect(mail.subject).toBe("Your course is published again: Japji Sahib basics");
    expect(mail.text).not.toContain("ignored");
  });
});
