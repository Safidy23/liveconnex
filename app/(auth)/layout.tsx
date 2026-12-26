import { Logo } from "@/components/layout/logo";
import { Card, Notice } from "@/components/ui";
import { isConfigured } from "@/lib/env";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <div className="text-center"><Logo /></div>
      {!isConfigured && <Notice>Supabase n’est pas encore configuré : renseignez les variables de .env.example.</Notice>}
      <Card className="space-y-4 p-6">{children}</Card>
    </main>
  );
}
