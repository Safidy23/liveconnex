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
};

export const AUTHOR = "author:profiles!%_author_id_fkey(id, username, display_name, avatar_path)";

export function ago(date: string) {
  const minutes = Math.round((Date.now() - Date.parse(date)) / 60000);
  if (minutes < 1) return "à l’instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 1440) return `il y a ${Math.floor(minutes / 60)} h`;
  return new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}
