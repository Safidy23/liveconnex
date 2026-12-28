import { Ban, ChevronRight, CircleDashed, Eye, FileText, KeyRound, MessageSquare, Newspaper, ScrollText, Settings, ShieldCheck, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { BlockedList, LimitOldPosts } from "@/components/profile/privacy-controls";
import { PrivacyForm } from "@/components/profile/privacy-form";
import { Card } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { getProfiles, getRelations } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";

export const generateMetadata = async () => ({ title: (await getT())("Confidentialité") });

const ROW = "flex min-h-14 items-center gap-3 rounded-xl hover:bg-muted";
const ICON = "grid size-10 shrink-0 place-items-center rounded-full bg-brand/12 text-brand";

export default async function PrivacySettingsPage() {
  const t = await getT();
  const { supabase, user, profile } = await requireUser();
  const [relations, shared] = await Promise.all([
    getRelations(),
    // Table absente avant sa migration : le compteur reste à zéro.
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", user.id).eq("visibility", "public"),
  ]);
  const blocked = [...(await getProfiles(relations.blockedIds)).values()];
  const publicPosts = shared.count ?? 0;

  const stats = [
    { label: "Contacts", value: relations.friendIds.length, icon: Users, href: "/contacts" },
    { label: "Publications publiques", value: publicPosts, icon: Newspaper, href: "#audience" },
    { label: "Bloqués", value: blocked.length, icon: Ban, href: "#blocage" },
  ];
  const audience = [
    { icon: UserRound, what: "Profil", who: "Visible par les membres, sauf les personnes bloquées." },
    { icon: FileText, what: "Publications", who: "Vous choisissez « Contacts » ou « Tous les membres » pour chacune." },
    { icon: CircleDashed, what: "Stories", who: "Vos contacts uniquement, pendant 24 heures." },
    { icon: MessageSquare, what: "Messages", who: "Seules les personnes de la discussion peuvent les lire sur l’application." },
  ];
  const links = [
    { href: "/profile", icon: KeyRound, label: "Mot de passe et adresse e-mail" },
    { href: "/settings", icon: Settings, label: "Sessions et suppression du compte" },
    { href: "/privacy", icon: ScrollText, label: "Politique de confidentialité" },
  ];

  return (
    <>
      <header className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand to-accent p-5 text-white shadow-sm">
        <ShieldCheck size={44} aria-hidden />
        <h1 className="mt-3 text-2xl font-bold tracking-tight">{t("Centre de confidentialité")}</h1>
        <p className="text-sm">{t("Contrôlez qui voit quoi, et protégez votre compte.")}</p>
      </header>

      <ul className="grid grid-cols-3 gap-2">
        {stats.map(({ label, value, icon: Icon, href }) => (
          <li key={label}>
            <Link href={href} className="flex h-full flex-col items-center gap-1 rounded-2xl border border-line bg-surface p-3 text-center hover:bg-muted">
              <Icon size={20} className="text-brand" aria-hidden />
              <span className="text-2xl font-bold">{value}</span>
              <span className="text-xs text-fg-soft">{t(label)}</span>
            </Link>
          </li>
        ))}
      </ul>

      <PrivacyForm profile={profile} />

      <Card className="space-y-3">
        <h2 id="audience" className="flex items-center gap-2 font-bold"><Eye size={18} className="text-brand" aria-hidden />{t("Qui peut voir vos contenus")}</h2>
        <ul className="space-y-3">
          {audience.map(({ icon: Icon, what, who }) => (
            <li key={what} className="flex items-center gap-3">
              <span className={ICON}><Icon size={20} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block font-semibold">{t(what)}</span>
                <span className="block text-sm text-fg-soft">{t(who)}</span>
              </span>
            </li>
          ))}
        </ul>
        <LimitOldPosts userId={user.id} count={publicPosts} />
      </Card>

      <Card className="space-y-3">
        <h2 id="blocage" className="flex items-center gap-2 font-bold"><Ban size={18} className="text-brand" aria-hidden />{t("Personnes bloquées")}</h2>
        <p className="text-sm text-fg-soft">{t("Une personne bloquée ne peut plus vous contacter ni voir vos contenus.")}</p>
        <BlockedList people={blocked} />
      </Card>

      <Card className="space-y-1">
        <h2 className="font-bold">{t("Sécurité du compte")}</h2>
        {links.map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href} className={ROW}>
            <span className={ICON}><Icon size={20} aria-hidden /></span>
            <span className="flex-1 font-medium">{t(label)}</span>
            <ChevronRight size={18} aria-hidden />
          </Link>
        ))}
      </Card>
    </>
  );
}
