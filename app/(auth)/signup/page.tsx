import Link from "next/link";
import { AuthForm } from "@/components/layout/auth-form";
import { signup } from "../actions";

export const metadata = { title: "Inscription" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-xl font-bold">Créer un compte</h1>
      <AuthForm
        action={signup}
        submit="S’inscrire"
        inputs={[
          { name: "display_name", label: "Nom affiché", autoComplete: "name" },
          { name: "username", label: "Nom d’utilisateur (sans espaces, ex. jean_rakoto)", autoComplete: "username" },
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
          { name: "password", label: "Mot de passe (8 caractères min.)", type: "password", autoComplete: "new-password" },
        ]}
      />
      <p className="text-sm text-fg-soft">
        En vous inscrivant, vous acceptez les <Link href="/terms" className="text-brand">conditions</Link> et la{" "}
        <Link href="/privacy" className="text-brand">politique de confidentialité</Link>.
      </p>
      <p className="text-sm"><Link href="/login" className="text-brand">J’ai déjà un compte</Link></p>
    </>
  );
}
