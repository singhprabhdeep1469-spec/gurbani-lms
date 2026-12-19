import { getMessages } from "@/i18n";

const t = getMessages("en");

export default function CheckEmailPage() {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">{t.signIn.checkTitle}</h1>
      <p>{t.signIn.checkBody}</p>
    </section>
  );
}
