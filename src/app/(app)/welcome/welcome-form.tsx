"use client";
import Link from "next/link";
import { useActionState } from "react";
import type { Messages } from "@/i18n";
import { acceptWelcome } from "./actions";

export function WelcomeForm({ t, legal }: { t: Messages["welcome"]; legal: Messages["legal"] }) {
  const [state, action, pending] = useActionState(acceptWelcome, {});
  const box = "mt-1 size-5 shrink-0";
  return (
    <form action={action} className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="sr-only">{t.title}</legend>
        <label className="flex gap-3">
          <input type="checkbox" name="adult" className={box} aria-describedby="adult-help" />
          <span>{t.adult}<span id="adult-help" className="block text-sm text-muted">{t.adultHelp}</span></span>
        </label>
        <label className="flex gap-3">
          <input type="checkbox" name="terms" className={box} />
          <span>{t.terms} <Link href="/legal/terms" className="underline">({legal.terms})</Link></span>
        </label>
        <label className="flex gap-3">
          <input type="checkbox" name="privacy" className={box} />
          <span>{t.privacy} <Link href="/legal/privacy" className="underline">({legal.privacy})</Link></span>
        </label>
      </fieldset>
      {state.error && <p role="alert" className="text-red-700 dark:text-red-300">{t.mustAccept}</p>}
      <button type="submit" disabled={pending} className="rounded-md bg-accent px-5 py-3 font-medium text-accent-fg">
        {t.submit}
      </button>
    </form>
  );
}
