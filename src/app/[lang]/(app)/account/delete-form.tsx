"use client";
import { useActionState } from "react";
import type { Messages } from "@/i18n";
import { deleteAccount } from "./actions";

export function DeleteForm({ t }: { t: Messages["account"] }) {
  const [state, action, pending] = useActionState(deleteAccount, {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="confirm" className="block">{t.deleteConfirm}</label>
      <input id="confirm" name="confirm" autoComplete="off" className="rounded-md border border-border bg-surface px-3 py-2" />
      {state.error && <p role="alert" className="text-red-700 dark:text-red-300">{t.deleteConfirm}</p>}
      <button type="submit" disabled={pending} className="block rounded-md border-2 border-red-700 px-4 py-2 font-medium text-red-800 dark:border-red-400 dark:text-red-300">
        {t.delete}
      </button>
    </form>
  );
}
