"use client";

import { useActionState } from "react";
import { reportUser } from "@/app/(app)/actions";
import { Button, inputClass, Notice } from "@/components/ui";

export function ReportForm({ target }: { target: string }) {
  const [state, action, pending] = useActionState(reportUser, null);
  return (
    <details>
      <summary className="cursor-pointer text-sm text-fg-soft">Signaler ce compte</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="target_user_id" value={target} />
        <textarea name="reason" required minLength={5} maxLength={1000} rows={3} aria-label="Motif du signalement" className={inputClass} />
        {state?.error && <Notice kind="error">{state.error}</Notice>}
        {state?.success && <Notice>{state.success}</Notice>}
        <Button type="submit" variant="danger" disabled={pending}>Envoyer le signalement</Button>
      </form>
    </details>
  );
}
