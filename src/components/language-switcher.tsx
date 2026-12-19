"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { setLanguage } from "@/app/actions/language";
import { LOCALE_META, LOCALES, type Locale } from "@/i18n";

/** Language buttons, each labelled in its own language and script. */
export function LanguageSwitcher({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const returnTo = `${pathname}${search ? `?${search}` : ""}`;
  return (
    <form action={setLanguage} aria-label={label} className="flex items-center gap-1 text-sm" data-testid="language-switcher">
      <input type="hidden" name="returnTo" value={returnTo} />
      {LOCALES.map((l) => (
        <button
          key={l}
          name="locale"
          value={l}
          lang={LOCALE_META[l].htmlLang}
          aria-current={l === current ? "true" : undefined}
          className={`rounded px-2 py-1 ${l === current ? "bg-accent text-accent-fg" : "underline-offset-4 hover:underline"}`}
        >
          {LOCALE_META[l].label}
        </button>
      ))}
    </form>
  );
}
