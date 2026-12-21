import Link from "next/link";

/** Tabs between admin pages. Only links the person may use are shown. */
export function AdminNav({ current, links }: { current: string; links: { href: string; label: string }[] }) {
  if (links.length < 2) return null;
  return (
    <nav aria-label="Admin" className="flex flex-wrap gap-4 border-b border-border pb-2">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined} className={l.href === current ? "font-semibold" : "underline-offset-4 hover:underline"}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
