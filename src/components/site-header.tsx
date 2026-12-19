import Link from "next/link";
import { Suspense } from "react";
import { getMessages } from "@/i18n";
import { can } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/server/session";
import { SignOutButton } from "./sign-out-button";

const t = getMessages("en");

async function UserNav() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/sign-in" className="rounded-md bg-accent px-4 py-2 font-medium text-accent-fg">
        {t.nav.signIn}
      </Link>
    );
  }
  return (
    <>
      <Link href="/dashboard" className="underline-offset-4 hover:underline">{t.nav.dashboard}</Link>
      <Link href="/practice" className="underline-offset-4 hover:underline">{t.nav.practice}</Link>
      <Link href="/sehaj-paath" className="underline-offset-4 hover:underline">{t.nav.sehaj}</Link>
      {can(user.grants, "course.create") && (
        <Link href="/teach" className="underline-offset-4 hover:underline">{t.nav.teach}</Link>
      )}
      {can(user.grants, "course.review") && (
        <Link href="/review" className="underline-offset-4 hover:underline">{t.nav.review}</Link>
      )}
      {can(user.grants, "user.list") && (
        <Link href="/admin/users" className="underline-offset-4 hover:underline">{t.nav.admin}</Link>
      )}
      <Link href="/account" className="underline-offset-4 hover:underline">{t.nav.account}</Link>
      <SignOutButton label={t.nav.signOut} />
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface print:hidden">
      <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-3">
        <Link href="/" className="mr-auto text-lg font-semibold">{t.app.name}</Link>
        <Link href="/courses" className="underline-offset-4 hover:underline">{t.nav.courses}</Link>
        <Suspense fallback={<span className="text-muted" aria-hidden>…</span>}>
          <UserNav />
        </Suspense>
      </nav>
    </header>
  );
}
