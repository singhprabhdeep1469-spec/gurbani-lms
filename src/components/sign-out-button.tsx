"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { clearSavedCourses, flushOutbox, offlineSupported, outboxClear } from "@/lib/offline-client";

export function SignOutButton({ label, owner, unsyncedWarning }: { label: string; owner: string; unsyncedWarning: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded-md border border-border px-3 py-1.5"
      onClick={async () => {
        if (offlineSupported()) {
          const left = await flushOutbox(owner).catch(() => 0);
          if (left > 0 && !window.confirm(unsyncedWarning)) return;
          // Saved pages show this person's progress; don't leave them on a shared device.
          await clearSavedCourses().catch(() => undefined);
          await outboxClear().catch(() => undefined);
        }
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      {label}
    </button>
  );
}
