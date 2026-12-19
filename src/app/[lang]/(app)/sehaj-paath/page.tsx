import type { Metadata } from "next";
import { beginSehajPaath, recordSehajAngs, undoSehajAng } from "@/app/actions/progress";
import { btnPrimary, btnSecondary, inputCls } from "@/components/forms";
import { ProgressBar } from "@/components/progress-bar";
import { TimeZoneInput } from "@/components/time-zone-input";
import { format } from "@/i18n";
import { localDay } from "@/lib/progress";
import { angsPerDayNeeded, compressRanges, nextUnreadAng, TOTAL_ANGS } from "@/lib/sehaj-paath";
import { activePaath } from "@/server/progress";
import { requireUser } from "@/server/session";
import type { Messages } from "@/i18n";
import { getT } from "@/i18n/server";

export const metadata: Metadata = { title: "Sehaj Paath" };

export default async function SehajPaathPage({ searchParams }: PageProps<"/[lang]/sehaj-paath">) {
  const user = await requireUser();
  const t = await getT();
  const { msg } = await searchParams;
  const paath = await activePaath(user.id);
  const active = paath && !paath.completedAt ? paath : null;

  const flash: Record<string, { text: string; error: boolean }> = {
    saved: { text: t.sehaj.saved, error: false },
    "invalid-range": { text: t.sehaj.invalidRange, error: true },
    "already-active": { text: t.sehaj.alreadyActive, error: true },
  };
  const f = typeof msg === "string" ? flash[msg] : undefined;

  return (
    <div className="max-w-2xl space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{t.sehaj.title}</h1>
        <p>{t.sehaj.intro}</p>
        <p className="text-sm text-muted">{t.sehaj.respect}</p>
      </div>
      {f && (
        <p role={f.error ? "alert" : "status"} data-testid="flash" className={`rounded-md border p-3 ${f.error ? "border-red-700 text-red-800 dark:border-red-400 dark:text-red-300" : "border-border bg-surface"}`}>
          {f.text}
        </p>
      )}

      {paath?.completedAt && <p className="rounded-md border border-border bg-surface p-4 font-medium">{t.sehaj.complete}</p>}

      {!active && (
        <form action={beginSehajPaath} className="space-y-3 rounded-md border border-border bg-surface p-4">
          <label htmlFor="targetDate" className="block text-sm font-medium">{t.sehaj.target}</label>
          <input id="targetDate" name="targetDate" type="date" className={inputCls} />
          <button className={btnPrimary}>{paath?.completedAt ? t.sehaj.startAnother : t.sehaj.start}</button>
        </form>
      )}

      {active && <ActivePaath paath={active} timezone={user.timezone} t={t} />}
    </div>
  );
}

async function ActivePaath({
  paath, timezone, t,
}: {
  paath: NonNullable<Awaited<ReturnType<typeof activePaath>>>;
  timezone: string | null;
  t: Messages;
}) {
  const read = new Set(paath.readings.map((r) => r.ang));
  const next = nextUnreadAng(read);
  const ranges = compressRanges(read);
  const target = paath.targetDate?.toISOString().slice(0, 10) ?? null;
  const pace = angsPerDayNeeded(read.size, localDay(new Date(), timezone), target);
  const lastRead = ranges.length ? ranges[ranges.length - 1][1] : null;

  return (
    <div className="space-y-6">
      <ProgressBar value={read.size} max={TOTAL_ANGS} label={format(t.sehaj.progress, { read: read.size, total: TOTAL_ANGS })} />
      {pace !== null && target && <p>{format(t.sehaj.pace, { date: target, n: pace })}</p>}

      {next !== null && (
        <div className="space-y-2 rounded-md border border-border bg-surface p-4">
          <p className="text-lg font-medium" data-testid="next-ang">{format(t.sehaj.next, { ang: next })}</p>
          <p className="text-sm text-muted">{t.sehaj.readerComing}</p>
          <form action={recordSehajAngs}>
            <input type="hidden" name="angs" value={next} />
            <TimeZoneInput />
            <button className={btnPrimary}>{format(t.sehaj.markNext, { ang: next })}</button>
          </form>
        </div>
      )}

      <form action={recordSehajAngs} className="space-y-2">
        <label htmlFor="angs" className="block text-sm font-medium">{t.sehaj.range}</label>
        <div className="flex gap-2">
          <input id="angs" name="angs" inputMode="numeric" className={inputCls} aria-describedby="angs-help" placeholder="12-15" />
          <TimeZoneInput />
          <button className={btnSecondary}>{t.sehaj.record}</button>
        </div>
        <p id="angs-help" className="text-sm text-muted">{t.sehaj.rangeHelp}</p>
      </form>

      <section className="space-y-2">
        <h2 className="font-medium">{t.sehaj.readRanges}</h2>
        <p data-testid="read-ranges">
          {ranges.length === 0 ? t.sehaj.none : ranges.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ")}
        </p>
        {/* Visual overview: one cell per Ang. Decorative — the text above is the accessible version. */}
        <div aria-hidden className="grid gap-px" style={{ gridTemplateColumns: "repeat(65, minmax(0, 1fr))" }}>
          {Array.from({ length: TOTAL_ANGS }, (_, i) => (
            <span key={i} className={`h-1.5 ${read.has(i + 1) ? "bg-accent" : "bg-border"}`} />
          ))}
        </div>
        {lastRead !== null && (
          <form action={undoSehajAng}>
            <input type="hidden" name="ang" value={lastRead} />
            <button className={btnSecondary}>{format(t.sehaj.undo, { ang: lastRead })}</button>
          </form>
        )}
      </section>
    </div>
  );
}
