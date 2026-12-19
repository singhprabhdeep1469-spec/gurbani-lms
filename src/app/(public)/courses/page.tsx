import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { pickText } from "@/lib/localized";
import { getPublishedCourses } from "@/server/catalog";

const t = getMessages("en");
export const metadata: Metadata = { title: t.learn.catalogTitle };

export default async function CatalogPage() {
  const courses = await getPublishedCourses();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t.learn.catalogTitle}</h1>
      {courses.length === 0 ? <p className="text-muted">{t.learn.empty}</p> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {courses.map((c) => (
            <li key={c.id} className="space-y-2 rounded-md border border-border bg-surface p-4">
              <h2 className="text-lg font-medium">
                <Link href={`/courses/${c.slug}`} className="underline-offset-4 hover:underline">{pickText(c.title, "en").text}</Link>
              </h2>
              <p className="text-sm text-muted">{t.levels[c.level]}</p>
              <p>{pickText(c.summary, "en").text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
