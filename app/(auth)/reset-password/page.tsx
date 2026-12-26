import { AuthForm } from "@/components/layout/auth-form";
import { resetPassword } from "../actions";

export const metadata = { title: "Nouveau mot de passe" };

export default function ResetPage() {
  return (
    <>
      <h1 className="text-xl font-bold">Nouveau mot de passe</h1>
      <AuthForm
        action={resetPassword}
        submit="Enregistrer"
        inputs={[
          { name: "password", label: "Nouveau mot de passe", type: "password", autoComplete: "new-password" },
          { name: "confirm", label: "Confirmation", type: "password", autoComplete: "new-password" },
        ]}
      />
    </>
  );
}
