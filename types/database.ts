export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  cover_path?: string | null;
  show_presence: boolean;
  read_receipts: boolean;
  notify_messages: boolean;
};

export type ProfileSummary = Pick<Profile, "id" | "username" | "display_name" | "avatar_path">;

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  reply_to: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
};

export type ConversationSummary = {
  id: string;
  other_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  last_content: string | null;
  last_at: string;
  last_deleted: boolean | null;
  last_has_attachment: boolean | null;
  unread: number;
};

export type Notification = {
  id: string;
  type: "message" | "friend_request" | "friend_accepted" | "post_tag" | "story_tag" | "mention" | "comment_reply";
  post_id?: string | null;
  conversation_id: string | null;
  read_at: string | null;
  created_at: string;
  actor: ProfileSummary | null;
};
