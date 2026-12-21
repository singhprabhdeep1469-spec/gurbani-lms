"use client";
import { useEffect, useState, type ReactNode } from "react";
import { newOpId, outboxAdd, outboxAll, offlineSupported, OUTBOX_SYNCED } from "@/lib/offline-client";

/**
 * A lesson-progress form that still works offline. Online, the server action runs as usual.
 * Offline, the change is queued on this device (IndexedDB) and sent to /api/progress later.
 */
export function OfflineProgressForm({
  action,
  type,
  lessonId,
  owner,
  queuedLabel,
  queuedView,
  children,
}: {
  action: (form: FormData) => Promise<void>;
  type: "lesson.complete" | "lesson.uncomplete";
  lessonId: string;
  owner: string;
  queuedLabel: string;
  /** What to show once the change is queued (e.g. the "completed" state). */
  queuedView: ReactNode;
  children: ReactNode;
}) {
  const [queued, setQueued] = useState(false);

  useEffect(() => {
    if (!offlineSupported()) return;
    let live = true;
    // A page re-opened from the offline copy should still show what is waiting to be sent.
    outboxAll()
      .then((ops) => {
        const last = ops.filter((o) => o.owner === owner && o.lessonId === lessonId).sort((a, b) => a.clientOpId.localeCompare(b.clientOpId)).at(-1);
        if (live && last?.type === type) setQueued(true);
      })
      .catch(() => undefined);
    const synced = () => setQueued(false);
    window.addEventListener(OUTBOX_SYNCED, synced);
    return () => {
      live = false;
      window.removeEventListener(OUTBOX_SYNCED, synced);
    };
  }, [owner, lessonId, type]);

  if (queued) {
    return (
      <div className="space-y-1" data-testid="progress-queued">
        {queuedView}
        <p role="status" className="text-sm text-muted">{queuedLabel}</p>
      </div>
    );
  }

  return (
    <form
      action={action}
      onSubmit={async (e) => {
        if (navigator.onLine || !offlineSupported()) return; // normal server action
        e.preventDefault(); // React skips the action when the submit is prevented
        const timeZone = new FormData(e.currentTarget).get("timeZone");
        await outboxAdd({
          clientOpId: newOpId(),
          owner,
          at: new Date().toISOString(),
          type,
          lessonId,
          ...(type === "lesson.complete" && typeof timeZone === "string" && timeZone ? { timeZone } : {}),
        });
        setQueued(true);
      }}
      className="flex flex-wrap items-center gap-3"
    >
      {children}
    </form>
  );
}
