"use client";

import { useActionState } from "react";
import { Button, Field, Notice } from "@/components/ui";
import type { FormState } from "@/types/forms";

type Input = { name: string; label: string; type?: string; autoComplete?: string };

export function AuthForm({
  action,
  inputs,
  submit,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  inputs: Input[];
  submit: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state?.error && <Notice kind="error">{state.error}</Notice>}
      {state?.success && <Notice>{state.success}</Notice>}
      {inputs.map((input) => (
        <Field key={input.name} {...input} required defaultValue={state?.values?.[input.name]} error={state?.fields?.[input.name]?.[0]} />
      ))}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Patientez…" : submit}
      </Button>
    </form>
  );
}
