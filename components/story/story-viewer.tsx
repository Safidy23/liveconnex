"use client";

import { RichText } from "@/components/ui/rich-text";
import { Eye, MessageSquare, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { relationAction } from "@/app/(app)/actions";
import { ago } from "@/components/feed/types";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/client";
import { BACKGROUNDS, type StoryGroup } from "./types";
import { useLocale, useT } from "@/lib/i18n/client";
import { FEELINGS } from "@/lib/feelings";

const DURATION = 6000;
const STEP = 100;

export function StoryViewer({ groups, start, userId, images, onSeen, onDeleted, onClose }: {
  groups: StoryGroup[];
  start: number;
  userId: string;
  images: Record<string, string>;
  onSeen: (id: string) => void;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [position, setPosition] = useState({ group: start, index: 0 });
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [viewers, setViewers] = useState<{ id: string; names: string[] } | null>(null);
  const [, startAction] = useTransition();
  const group = groups[position.group];
  const story = group?.stories[position.index];
  const own = story?.author_id === userId;
  const feeling = story?.feeling ? FEELINGS[story.feeling] : undefined;
  const tagged = (story?.story_tags ?? []).flatMap((tag) => tag.user?.display_name ?? []);

  const time = useRef(0);
  const advance = useRef(() => {});

  function go(direction: 1 | -1) {
    let { group: g, index: i } = position;
    i += direction;
    if (i >= groups[g].stories.length) {
      g += 1;
      i = 0;
    } else if (i < 0) {
      g -= 1;
      i = 0;
    }
    if (g >= groups.length) return onClose();
    time.current = 0;
    setElapsed(0);
    setPosition({ group: Math.max(g, 0), index: i });
  }

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      time.current += STEP;
      if (time.current >= DURATION) advance.current();
      else setElapsed(time.current);
    }, STEP);
    return () => clearInterval(timer);
  }, [paused]);

  // La minuterie appelle toujours la version à jour de go().
  useEffect(() => {
    advance.current = () => go(1);
  });

  // Marque la story comme vue, ou charge la liste des vues pour la mienne.
  useEffect(() => {
    if (!story) return;
    const supabase = createClient();
    if (!own) {
      void supabase.from("story_views").insert({ story_id: story.id }).then(() => onSeen(story.id));
      return;
    }
    void supabase
      .from("story_views")
      .select("viewer:profiles!story_views_viewer_id_fkey(display_name)")
      .eq("story_id", story.id)
      .then(({ data }) => {
        const rows = (data ?? []) as unknown as { viewer: { display_name: string } | null }[];
        setViewers({ id: story.id, names: rows.flatMap((r) => (r.viewer ? [r.viewer.display_name] : [])) });
      });
    // onSeen change à chaque rendu : seule la story affichée compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id, own]);

  async function remove() {
    if (!story || !window.confirm(t("Supprimer cette story ?"))) return setPaused(false);
    const supabase = createClient();
    const { error } = await supabase.from("stories").delete().eq("id", story.id);
    if (!error && story.image_path) await supabase.storage.from("story-media").remove([story.image_path]);
    onDeleted();
    onClose();
  }

  if (!story) return null;
  const names = viewers?.id === story.id ? viewers.names : [];

  return (
    <dialog ref={dialog} aria-label={t("Story de {name}", { name: group.author.display_name })} onClose={onClose} className="m-auto h-dvh max-h-dvh w-full max-w-md bg-black p-0 text-white backdrop:bg-black/90 sm:h-[92dvh] sm:rounded-3xl">
      <div className="relative flex h-full flex-col" style={{ background: story.image_path ? "#000" : BACKGROUNDS[story.background] }}>
        <div className="absolute inset-x-0 top-0 z-10 space-y-2 bg-gradient-to-b from-black/60 to-transparent p-3">
          <div className="flex gap-1">
            {group.stories.map((s, i) => (
              <span key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
                <span className="block h-full bg-white" style={{ width: i < position.index ? "100%" : i === position.index ? `${(elapsed / DURATION) * 100}%` : "0%" }} />
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Avatar name={group.author.display_name} path={group.author.avatar_path} size={36} />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {own ? t("Votre story") : group.author.display_name} <span className="font-normal text-white/80">· {ago(story.created_at, locale)}</span>
            </p>
            {own && <button type="button" aria-label={t("Supprimer la story")} onClick={() => { setPaused(true); void remove(); }} className="grid size-11 place-items-center"><Trash2 size={20} aria-hidden /></button>}
            <button type="button" aria-label={t("Fermer")} onClick={onClose} className="grid size-11 place-items-center"><X aria-hidden /></button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center"
          onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerCancel={() => setPaused(false)}>
          {story.image_path ? (
            images[story.image_path] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={images[story.image_path]} alt={story.content || t("Photo")} className="size-full object-contain" />
            )
          ) : (
            <p className="px-8 text-center text-2xl font-bold break-words whitespace-pre-wrap"><RichText text={story.content} /></p>
          )}
        </div>
        <button type="button" aria-label={t("Story précédente")} onClick={() => go(-1)} className="absolute top-24 bottom-24 left-0 w-1/3" />
        <button type="button" aria-label={t("Story suivante")} onClick={() => go(1)} className="absolute top-24 right-0 bottom-24 w-2/3" />

        <div className="absolute inset-x-0 bottom-0 z-10 space-y-2 bg-gradient-to-t from-black/70 to-transparent p-4 text-center">
          {story.image_path && story.content && <p className="break-words"><RichText text={story.content} /></p>}
          {(feeling || tagged.length > 0) && (
            <p className="text-sm font-semibold break-words">
              {feeling && `${feeling[0]} ${t(feeling[1])} `}
              {tagged.length > 0 && t("avec {names}", { names: tagged.join(", ") })}
            </p>
          )}
          {own ? (
            <details onToggle={(e) => setPaused(e.currentTarget.open)}>
              <summary className="flex cursor-pointer list-none items-center justify-center gap-2 text-sm font-semibold">
                <Eye size={18} aria-hidden /> {names.length} {t(names.length > 1 ? "vues" : "vue")}
              </summary>
              <p className="mt-1 text-sm">{names.join(", ") || t("Personne pour le moment.")}</p>
            </details>
          ) : (
            <button type="button" onClick={() => startAction(async () => { await relationAction("message", story.author_id); })}
              className="mx-auto flex min-h-11 items-center gap-2 rounded-full border border-white/60 px-5 text-sm font-semibold">
              <MessageSquare size={18} aria-hidden />{" "}{t("Répondre")}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
