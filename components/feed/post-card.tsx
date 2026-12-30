"use client";

import { Globe, MessageCircle, MoreHorizontal, Pencil, RotateCcw, SmilePlus, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, Card, cn, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/client";
import { ago, AUTHOR, EMOJIS, type Post } from "./types";
import type { ProfileSummary } from "@/types/database";
import { useLocale, useT } from "@/lib/i18n/client";
import { ShareButton } from "./share-button";
import { MentionField } from "./mention-field";
import { RichText } from "@/components/ui/rich-text";
import { useLive } from "@/hooks/use-live";
import { FEELINGS } from "@/lib/feelings";
import { StarButton } from "@/components/favorites/star-button";

const MENU = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted";

// parent_id est absent tant que la migration des réponses n'est pas appliquée.
type Comment = { id: string; author_id: string; content: string; created_at: string; parent_id?: string | null; author: ProfileSummary | null };

export function PostCard({ post, me, image, onDeleted }: { post: Post; me: ProfileSummary; image?: string; onDeleted: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [reactions, setReactions] = useState(post.post_reactions);
  const [count, setCount] = useState(post.post_comments[0]?.count ?? 0);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [replying, setReplying] = useState<Comment | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  const [text, setText] = useState(post.content);
  const [visibility, setVisibility] = useState(post.visibility);
  const [edit, setEdit] = useState<{ content: string; visibility: Post["visibility"] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [trashed, setTrashed] = useState(false);
  // Nouvelle version reçue en direct : le texte et les compteurs suivent.
  const [source, setSource] = useState(post);
  if (source !== post) {
    setSource(post);
    setText(post.content);
    setVisibility(post.visibility);
    setReactions(post.post_reactions);
    setCount(post.post_comments[0]?.count ?? 0);
  }
  const mine = reactions.find((r) => r.user_id === me.id)?.emoji;
  const own = post.author_id === me.id;

  async function react(emoji: string) {
    setPicking(false);
    const before = reactions;
    const others = reactions.filter((r) => r.user_id !== me.id);
    // Affichage immédiat, annulé si le serveur refuse.
    setReactions(mine === emoji ? others : [...others, { user_id: me.id, emoji }]);
    const table = createClient().from("post_reactions");
    const { error } =
      mine === emoji
        ? await table.delete().eq("post_id", post.id).eq("user_id", me.id)
        : mine
          ? await table.update({ emoji }).eq("post_id", post.id).eq("user_id", me.id)
          : await table.insert({ post_id: post.id, emoji });
    if (error) setReactions(before);
    setError(error ? t("Réaction impossible.") : "");
  }

  async function loadComments() {
    const { data, error } = await createClient()
      .from("post_comments")
      .select(`*, ${AUTHOR.replace("%", "post_comments")}`)
      .eq("post_id", post.id)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) return setError(t("Commentaires indisponibles."));
    setComments((data as unknown as Comment[]).reverse());
  }

  const toggleComments = () => (comments ? setComments(null) : loadComments());
  useLive(comments ? ["post_comments"] : [], () => void loadComments());

  async function comment(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    const { data, error } = await createClient()
      .from("post_comments")
      .insert({ post_id: post.id, content: draft.trim(), ...(replying && { parent_id: replying.id }) })
      .select("*")
      .single();
    setSending(false);
    if (error) return setError(t("Commentaire impossible."));
    setComments((list) => [...(list ?? []), { ...data, author: me }]);
    setCount((n) => n + 1);
    setDraft("");
    setReplying(null);
    setError("");
  }

  async function removeComment(id: string) {
    if (!window.confirm(t("Supprimer ce commentaire ?"))) return;
    const { error } = await createClient().from("post_comments").delete().eq("id", id);
    if (error) return setError(t("Suppression impossible."));
    // Les réponses partent avec leur commentaire.
    const gone = comments?.filter((c) => c.id === id || c.parent_id === id).length ?? 1;
    setComments((list) => list?.filter((c) => c.id !== id && c.parent_id !== id) ?? null);
    setCount((n) => n - gone);
    setReplying(null);
  }

  function reply(target: Comment) {
    setReplying(target);
    // La personne à qui l'on répond est mentionnée, donc prévenue.
    if (target.author && target.author_id !== me.id) setDraft(`@${target.author.username} `);
    requestAnimationFrame(() => document.getElementById(`comment-${post.id}`)?.focus());
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!edit || saving) return;
    const next = { content: edit.content.trim(), visibility: edit.visibility };
    setSaving(true);
    const { error } = await createClient().from("posts").update(next).eq("id", post.id).select("id").single();
    setSaving(false);
    if (error) return setError(t("Modification impossible."));
    setText(next.content);
    setVisibility(next.visibility);
    setEdit(null);
    setError("");
  }

  // Vers la corbeille, sans confirmation : l'annulation est immédiate.
  async function remove() {
    const supabase = createClient();
    const moved = await supabase.rpc("trash_post", { post: post.id });
    if (!moved.error) return setTrashed(true);
    if (moved.error.code !== "PGRST202") return setError(t("Suppression impossible."));
    if (!window.confirm(t("La corbeille n’est pas encore activée. Supprimer définitivement ?"))) return;
    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    if (error) return setError(t("Suppression impossible."));
    if (post.image_path) await supabase.storage.from("post-media").remove([post.image_path]);
    onDeleted();
  }

  async function undo() {
    const { error } = await createClient().rpc("restore_post", { post: post.id });
    if (error) return setError(t("Action impossible."));
    setTrashed(false);
    setError("");
  }

  // Une réponse dont le commentaire n'est pas chargé s'affiche au premier niveau.
  const threads = (comments ?? []).filter((c) => !c.parent_id || !comments!.some((p) => p.id === c.parent_id));
  const row = (c: Comment) => (
    <div className="flex gap-2">
      <Avatar name={c.author?.display_name ?? "?"} path={c.author?.avatar_path} size={32} />
      <div className="min-w-0">
        <p className="rounded-2xl bg-muted px-3 py-2 text-sm break-words">
          <strong className="block">{c.author?.display_name ?? t("Membre")}</strong><RichText text={c.content} />
        </p>
        <p className="flex gap-3 px-2 text-xs text-fg-soft">
          <span>{ago(c.created_at, locale)}</span>
          {c.parent_id !== undefined && <button type="button" className="font-semibold" onClick={() => reply(c)}>{t("Répondre")}</button>}
          {(own || c.author_id === me.id) && <button type="button" onClick={() => void removeComment(c.id)}>{t("Supprimer")}</button>}
        </p>
      </div>
    </div>
  );
  const Visibility = visibility === "public" ? Globe : Users;
  const name = post.author?.display_name ?? t("Membre");
  const feeling = post.feeling ? FEELINGS[post.feeling] : undefined;
  const tagged = (post.post_tags ?? []).flatMap((tag) => tag.user ?? []);

  if (trashed)
    return (
      <Card className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand/12 text-brand"><Trash2 size={20} aria-hidden /></span>
        <p role="status" className="min-w-0 flex-1 text-sm">
          {t("Publication déplacée dans la corbeille.")}
          {error && <span className="block text-danger">{error}</span>}
        </p>
        <Button variant="secondary" onClick={() => void undo()}><RotateCcw size={16} aria-hidden />{" "}{t("Annuler")}</Button>
      </Card>
    );

  return (
    <Card className="p-0!">
      <article>
        <header className="flex items-center gap-3 p-4 pb-2">
          <Avatar name={name} path={post.author?.avatar_path} size={44} />
          <div className="min-w-0 flex-1">
            <Link href={own ? "/profile" : `/u/${post.author?.username}`} className="block truncate font-semibold">{name}</Link>
            {(feeling || tagged.length > 0) && (
              <p className="text-sm break-words text-fg-soft">
                {feeling && <span>{feeling[0]} {t(feeling[1])} </span>}
                {tagged.length > 0 && (
                  <span>
                    {t("avec")}{" "}
                    {tagged.map((person, i) => (
                      <span key={person.id}>{i > 0 && ", "}<Link href={`/u/${person.username}`} className="font-semibold text-fg">{person.display_name}</Link></span>
                    ))}
                  </span>
                )}
              </p>
            )}
            <p className="flex items-center gap-1 text-xs text-fg-soft">
              <span suppressHydrationWarning>{ago(post.created_at, locale)}</span> ·
              <Visibility size={12} aria-label={visibility === "public" ? t("Tous les membres") : t("Contacts")} />
            </p>
          </div>
          <StarButton kind="post" id={post.id} onError={setError} className="self-start" />
          {own && (
            <details ref={menu} className="relative self-start">
              <summary aria-label={t("Plus d’actions")} className="grid size-11 cursor-pointer list-none place-items-center rounded-full text-fg-soft hover:bg-muted [&::-webkit-details-marker]:hidden">
                <MoreHorizontal size={20} aria-hidden />
              </summary>
              <div className="absolute right-0 z-20 mt-1 w-60 rounded-xl border border-line bg-surface p-1 shadow-lg">
                <button type="button" className={MENU} onClick={() => { menu.current!.open = false; setEdit({ content: text, visibility }); }}>
                  <Pencil size={18} aria-hidden />{t("Modifier la publication")}
                </button>
                <button type="button" className={cn(MENU, "text-danger")} onClick={() => { menu.current!.open = false; void remove(); }}>
                  <Trash2 size={18} aria-hidden />{t("Supprimer la publication")}
                </button>
              </div>
            </details>
          )}
        </header>
        {edit ? (
          <form onSubmit={save} className="space-y-2 px-4 pb-3">
            <MentionField userId={me.id} autoFocus value={edit.content} onValue={(content) => setEdit({ ...edit, content })} maxLength={2000} rows={3} aria-label={t("Modifier la publication")} className={inputClass} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" aria-label={t("Changer la visibilité")} onClick={() => setEdit({ ...edit, visibility: edit.visibility === "friends" ? "public" : "friends" })}>
                {edit.visibility === "friends" ? <><Users size={18} aria-hidden />{" "}{t("Contacts")}</> : <><Globe size={18} aria-hidden />{" "}{t("Tous les membres")}</>}
              </Button>
              <Button variant="secondary" className="ml-auto" onClick={() => { setEdit(null); setError(""); }}>{t("Annuler")}</Button>
              {/* Sans photo, le texte ne peut pas être vide. */}
              <Button type="submit" disabled={saving || (!edit.content.trim() && !post.image_path)}>{t("Enregistrer")}</Button>
            </div>
          </form>
        ) : (
          text && <p className="px-4 pb-3 break-words whitespace-pre-wrap"><RichText text={text} /></p>
        )}
        {post.image_path && (image
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={image} alt={t("Photo publiée par {name}", { name })} className="max-h-[32rem] w-full object-cover" />
          : <div className="h-48 bg-muted" />)}
        {reactions.length > 0 && (
          <p className="px-4 pt-2 text-sm text-fg-soft">{[...new Set(reactions.map((r) => r.emoji))].join("")} {reactions.length}</p>
        )}
        <div className="relative mt-2 grid grid-cols-3 border-t border-line">
          {picking && (
            <div role="group" aria-label={t("Réactions")} className="absolute bottom-full left-2 mb-1 flex rounded-full border border-line bg-surface p-1 shadow-lg">
              {EMOJIS.map((e) => (
                <button key={e} type="button" onClick={() => void react(e)} aria-pressed={mine === e} className={cn("size-11 rounded-full text-xl transition hover:scale-125", mine === e && "bg-brand/12")}>{e}</button>
              ))}
            </div>
          )}
          <button type="button" aria-expanded={picking} onClick={() => setPicking((v) => !v)} className={cn("flex min-h-12 items-center justify-center gap-2 text-sm font-semibold", mine ? "text-brand" : "text-fg-soft")}>
            {mine ? <span aria-hidden>{mine}</span> : <SmilePlus size={18} aria-hidden />}{" "}{t("Réagir")}
          </button>
          <button type="button" aria-expanded={comments !== null} onClick={() => void toggleComments()} className="flex min-h-12 items-center justify-center gap-2 text-sm font-semibold text-fg-soft">
            <MessageCircle size={18} aria-hidden />{" "}{t("Commenter")}{count > 0 && ` (${count})`}
          </button>
          <ShareButton postId={post.id} userId={me.id} />
        </div>
        {error && <div className="px-4 pb-3"><Notice kind="error">{error}</Notice></div>}
        {comments && (
          <div className="space-y-3 border-t border-line p-4">
            {threads.map((c) => (
              <div key={c.id} className="space-y-2">
                {row(c)}
                {comments.filter((r) => r.parent_id === c.id).map((r) => <div key={r.id} className="pl-10">{row(r)}</div>)}
              </div>
            ))}
            {replying && (
              <p className="flex items-center gap-2 text-xs text-fg-soft">
                {t("Réponse à {name}", { name: replying.author?.display_name ?? t("Membre") })}
                <button type="button" className="font-semibold text-brand" onClick={() => { setReplying(null); setDraft(""); }}>{t("Annuler")}</button>
              </p>
            )}
            <form onSubmit={comment} className="flex items-start gap-2">
              <MentionField userId={me.id} single id={`comment-${post.id}`} value={draft} onValue={setDraft} maxLength={1000} enterKeyHint="send" aria-label={t("Votre commentaire")} placeholder={t("Écrire un commentaire")} className={cn(inputClass, "resize-none rounded-3xl")} />
              <button type="submit" disabled={!draft.trim() || sending} className="min-h-11 px-2 text-sm font-bold text-brand disabled:opacity-40">{t("Envoyer")}</button>
            </form>
          </div>
        )}
      </article>
    </Card>
  );
}
