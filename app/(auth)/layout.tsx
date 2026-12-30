import { InstallButton } from "@/components/layout/install-button";
import { Logo } from "@/components/layout/logo";
import { Card, Notice } from "@/components/ui";
import { isConfigured } from "@/lib/env";
import { getT } from "@/lib/i18n/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <div className="space-y-3 text-center"><div><Logo large /></div><LanguageSwitcher /></div>
      {!isConfigured && <Notice>{t("Supabase n’est pas encore configuré : renseignez les variables de .env.example.")}</Notice>}
      <Card className="space-y-4 p-6">{children}</Card>
      <InstallButton wide />
    </main>
  );
}
