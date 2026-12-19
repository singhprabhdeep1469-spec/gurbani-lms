import type { Metadata } from "next";
import Link from "next/link";
import { Flash } from "@/components/forms";
import { format } from "@/i18n";
import { pickText } from "@/lib/localized";
import { db } from "@/server/db";
import { requirePermission } from "@/server/session";
import { getT, uiLocale } from "@/i18n/server";

export const metadata: Metadata = { title: "Review" };

export default async function ReviewQueuePage({ searchParams }: PageProps<"/[lang]/review">) {
  const user = await requirePermission("course.review");
  const t = await getT();
  const locale = await uiLocale();
  const { msg } = await searchParams;
  // Your own courses, and changes you submitted, are never in your queue (two-person rule).
  // (`not` alone would also hide courses whose author's account was deleted.)
  const courses = await db.course.findMany({
    where: {
      status: "IN_REVIEW",
      OR: [{ ownerId: null }, { ownerId: { not: user.id } }],
      reviews: { none: { decidedAt: null, submittedById: user.id } },
    },
    orderBy: { updatedAt: "asc" },
    select: { id: true, title: true, owner: { select: { name: true, email: true } } },
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t.review.title}</h1>
      <Flash msg={msg} t={t} />
      {courses.length === 0 ? <p className="text-muted">{t.review.empty}</p> : (
        <ul className="space-y-2">
          {courses.map((c) => (
            <li key={c.id} className="rounded-md border border-border bg-surface p-3">
              <Link href={`/review/${c.id}`} className="font-medium underline">{pickText(c.title, locale).text}</Link>{" "}
              <span className="text-muted">{format(t.review.by, { name: c.owner?.name || c.owner?.email || t.review.formerAuthor })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
