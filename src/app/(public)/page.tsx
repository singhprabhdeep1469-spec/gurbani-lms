import Link from "next/link";
import { getMessages } from "@/i18n";

const t = getMessages("en");

// Deliberately no Gurbani on the marketing page: scripture is shown only inside
// lessons and the Gurbani viewer, with its Ang reference and source.
export default function HomePage() {
  return (
    <section className="space-y-6 py-8">
      <h1 className="text-3xl font-semibold">{t.app.name}</h1>
      <p className="max-w-2xl text-lg">{t.app.tagline}</p>
      <p className="text-muted">{t.home.free}</p>
      <Link href="/sign-in" className="inline-block rounded-md bg-accent px-5 py-3 font-medium text-accent-fg">
        {t.home.start}
      </Link>
    </section>
  );
}
