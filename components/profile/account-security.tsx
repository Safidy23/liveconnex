"use client";

import { Ban, ChevronRight, KeyRound, Lock, Mail, Settings } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { changeEmail, changePassword } from "@/app/(app)/account-actions";
import { Button, Card, Field, Notice } from "@/components/ui";
import type { FormState } from "@/types/forms";

const summary = "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 font-medium hover:bg-muted [&::-webkit-details-marker]:hidden";

function Messages({ state }: { state: FormState }) {
  return (
    <>
      {state?.error && <Notice kind="error">{state.error}</Notice>}
      {state?.success && <Notice>{state.success}</Notice>}
    </>
  );
}

export function AccountSecurity({ email }: { email: string }) {
  const [password, savePassword, savingPassword] = useActionState(changePassword, null);
  const [mail, saveMail, savingMail] = useActionState(changeEmail, null);
  const links = [
    { href: "/settings/privacy", label: "Confidentialité", icon: Lock },
    { href: "/contacts", label: "Personnes bloquées et contacts", icon: Ban },
    { href: "/settings", label: "Apparence, sessions et suppression du compte", icon: Settings },
  ];
  return (
    <Card className="divide-y divide-line overflow-hidden p-0!">
      <details className="group">
        <summary className={summary}>
          <KeyRound size={20} className="text-brand" aria-hidden />
          <span className="flex-1">Changer le mot de passe</span>
          <ChevronRight size={18} className="transition group-open:rotate-90" aria-hidden />
        </summary>
        <form action={savePassword} className="space-y-3 p-4" noValidate>
          <Field label="Mot de passe actuel" name="current" type="password" autoComplete="current-password" error={password?.fields?.current?.[0]} />
          <Field label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" error={password?.fields?.password?.[0]} />
          <Field label="Confirmation" name="confirm" type="password" autoComplete="new-password" error={password?.fields?.confirm?.[0]} />
          <Messages state={password} />
          <Button type="submit" disabled={savingPassword}>{savingPassword ? "Patientez…" : "Mettre à jour"}</Button>
        </form>
      </details>
      <details className="group">
        <summary className={summary}>
          <Mail size={20} className="text-brand" aria-hidden />
          <span className="min-w-0 flex-1">
            Adresse e-mail
            <span className="block truncate text-sm font-normal text-fg-soft">{email}</span>
          </span>
          <ChevronRight size={18} className="transition group-open:rotate-90" aria-hidden />
        </summary>
        <form action={saveMail} className="space-y-3 p-4" noValidate>
          <Field label="Nouvelle adresse" name="email" type="email" autoComplete="email" error={mail?.fields?.email?.[0]} />
          <Field label="Mot de passe actuel" name="current" type="password" autoComplete="current-password" error={mail?.fields?.current?.[0]} />
          <Messages state={mail} />
          <Button type="submit" disabled={savingMail}>{savingMail ? "Patientez…" : "Changer d’adresse"}</Button>
        </form>
      </details>
      {links.map(({ href, label, icon: Icon }) => (
        <Link key={label} href={href} className={summary}>
          <Icon size={20} className="text-brand" aria-hidden />
          <span className="flex-1">{label}</span>
          <ChevronRight size={18} aria-hidden />
        </Link>
      ))}
    </Card>
  );
}
