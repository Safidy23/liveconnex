import { formatDate, translate, type Locale } from "@/lib/i18n";
import type { ProfileSummary } from "@/types/database";

export const EMOJIS = ["❤️", "👍", "😂", "😮", "😢"];

export type Post = {
  id: string;
  author_id: string;
  content: string;
  image_path: string | null;
  visibility: "friends" | "public";
  created_at: string;
  author: ProfileSummary | null;
  post_reactions: { user_id: string; emoji: string }[];
  post_comments: { count: number }[];
  feeling?: string | null;
  post_tags?: { user: ProfileSummary | null }[];
};

export const AUTHOR = "author:profiles!%_author_id_fkey(id, username, display_name, avatar_path)";

export const POST_SELECT = `*, ${AUTHOR.replace("%", "posts")}, post_reactions(user_id, emoji), post_comments(count)`;
/** Avec les amis identifiés (échoue avec PGRST200 tant que la migration n'est pas appliquée). */
export const POST_SELECT_TAGS = `${POST_SELECT}, post_tags(user:profiles(id, username, display_name, avatar_path))`;

export function ago(date: string, locale: Locale) {
  const minutes = Math.round((Date.now() - Date.parse(date)) / 60000);
  if (minutes < 1) return translate(locale, "à l’instant");
  if (minutes < 60) return translate(locale, "il y a {n} min", { n: minutes });
  if (minutes < 1440) return translate(locale, "il y a {n} h", { n: Math.floor(minutes / 60) });
  return formatDate(locale, date, "short");
}
