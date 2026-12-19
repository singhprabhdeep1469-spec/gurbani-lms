"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { clearSavedCourses, flushOutbox, offlineSupported, OUTBOX_SYNCED, outboxKeepOnly, pruneSavedCourses } from "@/lib/offline-client";

const OWNER_KEY = "gl-offline-owner";

/**
 * Registers the service worker, sends progress queued while offline, and clears
 * device data when the signed-in account changes (sign-out, deletion, another person).
 * `owner` is "" when signed out.
 */
export function PwaClient({ owner }: { owner: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!offlineSupported()) return;
    if (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "1") {
      navigator.serviceWorker.register("/sw.js").then(
        (reg) => reg.active?.postMessage({ type: "purge-expired" }),
        () => undefined,
      );
    }

    const previous = localStorage.getItem(OWNER_KEY);
    void (async () => {
      // Pages saved while signed in show that person's progress: remove them when they leave.
      // Pages saved while signed out hold nothing personal, so signing in keeps them.
      if (previous && previous !== owner) await clearSavedCourses();
      // Queued progress only ever goes to the account that made it.
      if (owner) await outboxKeepOnly(owner);
      localStorage.setItem(OWNER_KEY, owner);
      if (owner) await flushOutbox(owner);
      await pruneSavedCourses();
    })();

    if (!owner) return;
    const onOnline = () => void flushOutbox(owner);
    // Once queued progress is on the server, re-render the server parts of the page.
    const onSynced = () => router.refresh();
    window.addEventListener("online", onOnline);
    window.addEventListener(OUTBOX_SYNCED, onSynced);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener(OUTBOX_SYNCED, onSynced);
    };
  }, [owner, router]);
  return null;
}
