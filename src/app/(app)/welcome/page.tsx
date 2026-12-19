import { redirect } from "next/navigation";
import { getMessages } from "@/i18n";
import { requireUser } from "@/server/session";
import { WelcomeForm } from "./welcome-form";

export default async function WelcomePage() {
  const user = await requireUser({ allowOnboarding: true });
  if (!user.needsOnboarding) redirect("/dashboard");
  const t = getMessages(user.locale);
  return (
    <section className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">{t.welcome.title}</h1>
      <p>{t.welcome.intro}</p>
      <WelcomeForm t={t.welcome} legal={t.legal} />
    </section>
  );
}
