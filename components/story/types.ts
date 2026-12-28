import type { ProfileSummary } from "@/types/database";

export type Story = {
  id: string;
  author_id: string;
  content: string;
  image_path: string | null;
  background: number;
  created_at: string;
  author: ProfileSummary | null;
  feeling?: string | null;
  story_tags?: { user: ProfileSummary | null }[];
};

export type StoryGroup = { author: ProfileSummary; stories: Story[]; unseen: boolean };

export const BACKGROUNDS = [
  "linear-gradient(135deg,#b92f08,#ff8a1f)",
  "linear-gradient(135deg,#7b1fa2,#e8417a)",
  "linear-gradient(135deg,#0d5c9e,#19a7a1)",
  "linear-gradient(135deg,#1c6b3a,#7ab82c)",
  "linear-gradient(135deg,#1f1613,#5b4a43)",
];
