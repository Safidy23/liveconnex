import Link from "next/link";
import { notFound } from "next/navigation";
import { Attachment } from "@/components/chat/attachment";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClass, cn, Empty } from "@/components/ui";
import { listConversations } from "@/lib/conversations";
import { requireUser } from "@/lib/supabase/server";
import type { Message } from "@/types/database";
import { getT } from "@/lib/i18n/server";

const kinds = { all: "Tout", documents: "Documents", audio: "Musique", images: "Photos", videos: "Vidéos" };
const PAGE = 24;

export const generateMetadata = async () => ({ title: (await getT())("Fichiers") });

export default async function LibraryPage({
  params, searchParams,
}: {
  params: Promise<{ kind?: string[] }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const t = await getT();
  const segments = (await params).kind ?? [];
  const kind = (segments[0] ?? "all") as keyof typeof kinds;
  if (segments.length > 1 || !Object.hasOwn(kinds, kind)) notFound();
  const page = Math.max(0, Math.trunc(Number((await searchParams).page)) || 0);
  const { supabase } = await requireUser();
  const names = new Map((await listConversations()).map((c) => [c.id, c.display_name]));

  let query = supabase.from("messages").select("*").not("attachment_path", "is", null).in("conversation_id", [...names.keys()]);
  if (kind === "images" || kind === "videos" || kind === "audio") query = query.like("attachment_type", `${kind.replace(/s$/, "")}/%`);
  if (kind === "documents") for (const t of ["image", "video", "audio"]) query = query.not("attachment_type", "like", `${t}/%`);
  const { data, error } = await query.order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE);
  if (error) throw new Error("Chargement des fichiers impossible");
  const files = (data as Message[]).slice(0, PAGE);
  const base = kind === "all" ? "/library" : `/library/${kind}`;

  return (
    <>
      <PageHeader title={t("Fichiers")} subtitle={t("Partagés dans vos conversations")} />
      <nav aria-label={t("Type de fichier")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {Object.entries(kinds).map(([key, label]) => (
          <Link key={key} href={key === "all" ? "/library" : `/library/${key}`} aria-current={key === kind ? "page" : undefined} className={cn(buttonClass(key === kind ? "primary" : "secondary"), "shrink-0 rounded-full")}>
            {t(label)}
          </Link>
        ))}
      </nav>
      {files.length ? (
        <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
          {files.map((file) => (
            <li key={file.id} className="flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-line bg-surface p-3 [&_audio]:w-full [&_img]:h-40 [&_img]:w-full [&_img]:object-cover [&_video]:h-40 [&_video]:w-full">
              <div className="min-w-0 break-words"><Attachment message={file} /></div>
              <Link href={`/messages/${file.conversation_id}`} className="block truncate text-xs text-fg-soft">
                {names.get(file.conversation_id)} · {new Date(file.created_at).toLocaleDateString("fr-FR")}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={t("Aucun fichier")}>{t("Les fichiers envoyés dans vos conversations apparaîtront ici.")}</Empty>
      )}
      <div className="flex justify-between">
        {page > 0 ? <Link href={`${base}?page=${page - 1}`} className={buttonClass("secondary")}>{t("Plus récents")}</Link> : <span />}
        {data.length > PAGE && <Link href={`${base}?page=${page + 1}`} className={buttonClass("secondary")}>{t("Plus anciens")}</Link>}
      </div>
    </>
  );
}
