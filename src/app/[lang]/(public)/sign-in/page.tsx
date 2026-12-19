import type { Metadata } from "next";
import { Suspense } from "react";
import { enabledSocialProviders } from "@/server/auth";
import { SignInForm } from "./sign-in-form";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.nav.signIn };
}

export default async function SignInPage() {
  const t = await getT();
  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-semibold">{t.signIn.title}</h1>
      <Suspense>
        <SignInForm t={t.signIn} providers={enabledSocialProviders} />
      </Suspense>
    </section>
  );
}
