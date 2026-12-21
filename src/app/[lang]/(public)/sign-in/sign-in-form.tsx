"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { safeNextPath } from "@/lib/safe-redirect";
import type { Messages } from "@/i18n";

export function SignInForm({ t, providers }: { t: Messages["signIn"]; providers: ("google" | "apple")[] }) {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get("next"));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    const { error } = await authClient.signIn.magicLink({ email, callbackURL: next });
    setPending(false);
    if (error) setError(t.error);
    else router.push("/sign-in/check-email");
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <label htmlFor="email" className="block font-medium">{t.emailLabel}</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-describedby="email-help"
          className="w-full rounded-md border border-border bg-surface px-3 py-2"
        />
        <p id="email-help" className="text-sm text-muted">{t.emailHelp}</p>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-md bg-accent px-4 py-3 font-medium text-accent-fg disabled:opacity-60"
        >
          {pending ? t.sending : t.submit}
        </button>
      </form>
      {providers.length > 0 && (
        <div className="space-y-3">
          <p className="text-center text-muted">{t.or}</p>
          {providers.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => authClient.signIn.social({ provider: p, callbackURL: next })}
              className="w-full rounded-md border border-border bg-surface px-4 py-3 font-medium"
            >
              {p === "google" ? t.google : t.apple}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
