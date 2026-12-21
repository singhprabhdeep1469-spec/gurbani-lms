import { getT } from "@/i18n/server";

export default async function CheckEmailPage() {
  const t = await getT();
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">{t.signIn.checkTitle}</h1>
      <p>{t.signIn.checkBody}</p>
    </section>
  );
}
