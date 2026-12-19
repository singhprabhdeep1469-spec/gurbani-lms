import type { Metadata } from "next";
import { Suspense } from "react";
import { getMessages } from "@/i18n";
import { enabledSocialProviders } from "@/server/auth";
import { SignInForm } from "./sign-in-form";

const t = getMessages("en");
export const metadata: Metadata = { title: t.nav.signIn };

export default function SignInPage() {
  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-semibold">{t.signIn.title}</h1>
      <Suspense>
        <SignInForm t={t.signIn} providers={enabledSocialProviders} />
      </Suspense>
    </section>
  );
}
