"use client";

import { Bell, LayoutGrid, Menu, MessageSquare, UserRound, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useOnline } from "@/hooks/use-online";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";
import { Logo } from "./logo";
import { activeHref, groups } from "./nav";
import { NavEntry } from "./nav-entry";
import { useT } from "@/lib/i18n/client";
import { LanguageSwitcher } from "./language-switcher";

const tabs = [
  { href: "/feed", label: "Accueil", icon: LayoutGrid },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/messages", label: "Messages", icon: MessageSquare },
  { href: "/notifications", label: "Alertes", icon: Bell },
  { href: "/profile", label: "Profil", icon: UserRound },
];

export function AppShell({ me, showPresence, children }: { me: ProfileSummary; showPresence: boolean; children: React.ReactNode }) {
  const t = useT();
  const userId = me.id;
  const path = usePathname();
  const router = useRouter();
  const online = useOnline();
  const [unread, setUnread] = useState(0);
  const [invite, setInvite] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  const current = activeHref(path);

  const refreshUnread = useCallback(async () => {
    const { count } = await createClient()
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    setUnread(count ?? 0);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("my-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
        void refreshUnread();
        router.refresh();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refreshUnread();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, refreshUnread, router]);

  // Ma présence, visible par mes contacts seulement.
  useEffect(() => {
    if (!showPresence) return;
    const supabase = createClient();
    const channel = supabase.channel(`presence:${userId}`, { config: { private: true } });
    channel.on("presence", { event: "sync" }, () => {}).subscribe((status) => {
      if (status === "SUBSCRIBED") void channel.track({ at: Date.now() });
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, showPresence]);

  async function share() {
    drawer.current?.close();
    const url = `${window.location.origin}/signup`;
    try {
      if (navigator.share) return await navigator.share({ title: "LIVE CONNEX", text: t("Retrouvez-moi sur LIVE CONNEX : @{name}", { name: me.username }), url });
      await navigator.clipboard.writeText(url);
      setInvite(t("Lien d’invitation copié."));
    } catch (error) {
      // Partage annulé, ou contexte non sécurisé (HTTP) : on montre le lien.
      if ((error as Error).name !== "AbortError") setInvite(url);
    }
  }

  const inConversation = /^\/messages\/(?!new$).+/.test(path);
  const badge = unread > 99 ? "99+" : unread;

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[72px] shrink-0 flex-col items-center border-r border-line bg-surface py-3 md:flex">
        <Link href="/feed" aria-label="LIVE CONNEX" className="mb-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={36} height={36} />
        </Link>
        <nav aria-label={t("Navigation principale")} className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]">
          {groups.map((group, index) => (
            <div key={index} className={cn("flex flex-col items-center gap-1", index > 0 && "mt-2 border-t border-line pt-3")}>
              {group.map((item) => (
                <NavEntry key={item.label} item={item} active={item.href === current} onShare={() => void share()} />
              ))}
            </div>
          ))}
        </nav>
        <Link href="/profile" aria-label={t("Mon profil")} className="mt-2"><Avatar name={me.display_name} path={me.avatar_path} size={36} /></Link>
      </aside>

      <div className="min-w-0 flex-1">
        {!inConversation && (
          <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-line bg-surface/95 px-2 backdrop-blur md:hidden">
            <button type="button" aria-label={t("Ouvrir le menu")} className="grid size-12 place-items-center rounded-full active:bg-muted" onClick={() => drawer.current?.showModal()}>
              <Menu aria-hidden />
            </button>
            <Logo href="/feed" />
            <Link href="/profile" aria-label={t("Mon profil")} className="ml-auto mr-2"><Avatar name={me.display_name} path={me.avatar_path} size={34} /></Link>
          </header>
        )}
        {!online && <div className="px-4 pt-2"><Notice kind="error">{t("Hors ligne. Reconnexion en attente…")}</Notice></div>}
        {invite && (
          <div className="flex items-center gap-2 px-4 pt-2" role="status">
            <input readOnly value={invite} aria-label={t("Invitation")} className={inputClass} onFocus={(e) => e.target.select()} />
            <button type="button" aria-label={t("Fermer")} className="p-3" onClick={() => setInvite("")}><X size={18} aria-hidden /></button>
          </div>
        )}
        <main className={inConversation ? "" : "mx-auto max-w-3xl space-y-5 p-4 pb-28 md:p-8"}>{children}</main>
      </div>

      <dialog
        ref={drawer}
        aria-label={t("Menu")}
        className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-line bg-surface p-0 text-fg backdrop:bg-black/50"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-line p-4">
            <Avatar name={me.display_name} path={me.avatar_path} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{me.display_name}</span>
              <span className="block truncate text-sm text-fg-soft">@{me.username}</span>
            </span>
            <button type="button" aria-label={t("Fermer le menu")} className="grid size-11 place-items-center rounded-full active:bg-muted" onClick={() => drawer.current?.close()}>
              <X aria-hidden />
            </button>
          </div>
          <nav aria-label={t("Toutes les rubriques")} className="flex-1 overflow-y-auto p-2">
            {groups.map((group, index) => (
              <div key={index} className={cn(index > 0 && "mt-2 border-t border-line pt-2")}>
                {group.map((item) => (
                  <NavEntry key={item.label} item={item} wide active={item.href === current} onShare={() => void share()} onNavigate={() => drawer.current?.close()} />
                ))}
              </div>
            ))}
          </nav>
          <div className="border-t border-line p-3 text-center"><LanguageSwitcher /></div>
        </div>
      </dialog>

      {!inConversation && (
        <nav aria-label={t("Navigation mobile")} className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = path === href || path.startsWith(`${href}/`);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium", active ? "text-brand" : "text-fg-soft")}>
                <span className={cn("grid h-8 w-14 place-items-center rounded-full transition", active && "bg-brand/12")}>
                  <Icon size={22} strokeWidth={1.75} aria-hidden />
                </span>
                {t(label)}
                {href === "/notifications" && unread > 0 && (
                  <span className="absolute top-1.5 left-1/2 ml-2 rounded-full bg-brand px-1.5 text-[11px] font-bold text-on-brand">
                    {badge}<span className="sr-only">{" "}{t("non lues")}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
