import Link from "next/link";
import { AuthForm } from "@/components/layout/auth-form";
import { forgotPassword } from "../actions";

export const metadata = { title: "Mot de passe oublié" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="text-xl font-bold">Mot de passe oublié</h1>
      <AuthForm action={forgotPassword} submit="Envoyer le lien" inputs={[{ name: "email", label: "E-mail", type: "email", autoComplete: "email" }]} />
      <p className="text-sm"><Link href="/login" className="text-brand">Retour à la connexion</Link></p>
    </>
  );
}
