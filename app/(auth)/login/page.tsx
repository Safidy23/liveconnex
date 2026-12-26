import Link from "next/link";
import { AuthForm } from "@/components/layout/auth-form";
import { Notice } from "@/components/ui";
import { login } from "../actions";

export const metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1 className="text-xl font-bold">Connexion</h1>
      {error === "link" && <Notice kind="error">Lien invalide ou expiré.</Notice>}
      <AuthForm
        action={login}
        submit="Se connecter"
        inputs={[
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
          { name: "password", label: "Mot de passe", type: "password", autoComplete: "current-password" },
        ]}
      />
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="text-brand">Mot de passe oublié ?</Link>
        <Link href="/signup" className="text-brand">Créer un compte</Link>
      </p>
    </>
  );
}
