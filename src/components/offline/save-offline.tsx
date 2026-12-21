"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { format } from "@/i18n";
import type { OfflineMeta } from "@/lib/offline";
import { offlineSupported, removeCourse, saveCourse, savedCourse } from "@/lib/offline-client";

type Labels = { title: string; help: string; save: string; saving: string; saved: string; update: string; remove: string; unsupported: string; blocked: string; failed: string };
type State =
  | { kind: "idle" }
  | { kind: "saving"; done: number; total: number }
  | { kind: "saved"; meta: OfflineMeta }
  | { kind: "blocked"; sources: string[] }
  | { kind: "failed" };

const noop = () => () => {};

export function SaveOffline({ slug, title, labels, dateLocale }: { slug: string; title: string; labels: Labels; dateLocale: string }) {
  const supported = useSyncExternalStore(noop, offlineSupported, () => true);
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    if (!offlineSupported()) return;
    let live = true;
    savedCourse(slug).then((meta) => live && meta && setState({ kind: "saved", meta })).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);

  async function save() {
    setState({ kind: "saving", done: 0, total: 0 });
    const r = await saveCourse(slug, title, (done, total) => setState({ kind: "saving", done, total })).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (r.ok) setState({ kind: "saved", meta: r.meta });
    else if (r.reason === "licence") setState({ kind: "blocked", sources: r.sources });
    else setState({ kind: "failed" });
  }

  const btn = "rounded-md border border-border px-3 py-1.5 disabled:opacity-60";
  return (
    <section aria-labelledby="offline-title" className="space-y-2 rounded-lg border border-border bg-surface p-4 print:hidden" data-testid="save-offline">
      <h2 id="offline-title" className="font-medium">{labels.title}</h2>
      {!supported ? (
        <p className="text-sm text-muted">{labels.unsupported}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{labels.help}</p>
          <div aria-live="polite" className="text-sm">
            {state.kind === "saving" && <p>{format(labels.saving, { done: state.done, total: state.total || "…" })}</p>}
            {state.kind === "saved" && (
              <p data-testid="offline-saved">
                ✓ {format(labels.saved, { date: new Date(state.meta.expiresAt).toLocaleDateString(dateLocale, { dateStyle: "long" }) })}
              </p>
            )}
            {state.kind === "blocked" && <p role="alert">{format(labels.blocked, { sources: state.sources.join("; ") })}</p>}
            {state.kind === "failed" && <p role="alert">{labels.failed}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {state.kind !== "blocked" && (
              <button type="button" className={btn} disabled={state.kind === "saving"} onClick={save}>
                {state.kind === "saved" ? labels.update : labels.save}
              </button>
            )}
            {state.kind === "saved" && (
              <button type="button" className={btn} onClick={async () => { await removeCourse(slug); setState({ kind: "idle" }); }}>
                {labels.remove}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
