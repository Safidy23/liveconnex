import {
  Files, FileText, History, Image, LayoutGrid, Lock, MessageSquare, MessageSquarePlus, Music,
  Settings, Share2, Star, Trash2, UserRoundSearch, Users, Video, type LucideIcon,
} from "lucide-react";

export type NavItem = { label: string; icon: LucideIcon; href?: string; action?: "share" };

/** Entrées sans href ni action : affichées comme « bientôt disponibles ». */
export const groups: NavItem[][] = [
  [
    { label: "Accueil", icon: LayoutGrid, href: "/feed" },
    { label: "Fichiers", icon: Files, href: "/library" },
    { label: "Documents", icon: FileText, href: "/library/documents" },
    { label: "Musique", icon: Music, href: "/library/audio" },
    { label: "Photos", icon: Image, href: "/library/images" },
    { label: "Vidéos", icon: Video, href: "/library/videos" },
    { label: "Messages", icon: MessageSquare, href: "/messages" },
    { label: "Contacts", icon: Users, href: "/contacts" },
    { label: "Trouver des personnes", icon: UserRoundSearch, href: "/people" },
    { label: "Confidentialité", icon: Lock, href: "/settings/privacy" },
  ],
  [
    { label: "Favoris", icon: Star, href: "/favorites" },
    { label: "Inviter", icon: Share2, action: "share" },
    { label: "Corbeille", icon: Trash2, href: "/trash" },
    { label: "Historique", icon: History, href: "/notifications" },
    { label: "Nouveau message", icon: MessageSquarePlus, href: "/messages/new" },
    { label: "Paramètres", icon: Settings, href: "/settings" },
  ],
];

const hrefs = groups.flat().flatMap((i) => (i.href ? [i.href] : []));

/** L'entrée active est la route la plus précise qui correspond. */
export function activeHref(path: string) {
  return hrefs.filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
}
