"use client";

import { useRouter } from "next/navigation";
import type { ProfileSummary } from "@/types/database";
import { PostCard } from "./post-card";
import type { Post } from "./types";

export function SinglePost({ post, me, image }: { post: Post; me: ProfileSummary; image?: string }) {
  const router = useRouter();
  return <PostCard post={post} me={me} image={image} onDeleted={() => router.push("/feed")} />;
}
