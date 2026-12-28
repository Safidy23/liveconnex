import Link from "next/link";
import { z } from "zod";
import { SinglePost } from "@/components/feed/single-post";
import { POST_SELECT, POST_SELECT_TAGS, type Post } from "@/components/feed/types";
import { buttonClass, Empty } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Publication") });

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const id = z.uuid().safeParse((await params).id);
  const { supabase, profile } = await requireUser();
  // RLS : une publication réservée aux contacts reste invisible aux autres.
  const run = (columns: string) => supabase.from("posts").select(columns).eq("id", id.data!).maybeSingle();
  let result = id.success ? await run(POST_SELECT_TAGS) : null;
  if (result?.error?.code === "PGRST200") result = await run(POST_SELECT);
  const data = result?.data;
  const post = data as unknown as Post | null;
  const image = post?.image_path ? (await supabase.storage.from("post-media").createSignedUrl(post.image_path, 3600)).data?.signedUrl : undefined;
  const me = { id: profile.id, username: profile.username, display_name: profile.display_name, avatar_path: profile.avatar_path };

  return (
    <>
      <Link href="/feed" className={buttonClass("secondary")}>{t("Retour à l’accueil")}</Link>
      {post ? (
        <SinglePost post={post} me={me} image={image} />
      ) : (
        <Empty title={t("Publication indisponible")}>{t("Elle a été supprimée ou n’est pas partagée avec vous.")}</Empty>
      )}
    </>
  );
}
