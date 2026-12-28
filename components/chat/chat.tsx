"use client";

import { ArrowLeft, Check, CheckCheck, Clock, Paperclip, Reply, Search, Send, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, cn, Empty, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useOnline } from "@/hooks/use-online";
import { usePresence } from "@/hooks/use-presence";
import { createClient } from "@/lib/supabase/client";
import { ATTACHMENT_TYPES, checkFile, MAX_ATTACHMENT, messageSchema } from "@/lib/validations";
import type { ConversationSummary, Message } from "@/types/database";
import { Attachment } from "./attachment";
import { mergeMessages, type LocalMessage } from "./merge";
import { newId } from "@/lib/id";
import { useT } from "@/lib/i18n/client";

const PAGE = 30;
const EDIT_WINDOW = 15 * 60 * 1000;

export function Chat({ userId, conversation, canPost }: { userId: string; conversation: ConversationSummary; canPost: boolean }) {
  const t = useT();
  const [supabase] = useState(createClient);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [hasMore, setHasMore] = useState(false);
  const [connected, setConnected] = useState(true);
  const [typing, setTyping] = useState(false);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState<string | null>(null);
  const [found, setFound] = useState<Message[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const online = useOnline();
  const otherOnline = usePresence(conversation.other_id);
  const typingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyping = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const sending = useRef(new Set<string>());
  const id = conversation.id;

  const add = useCallback((rows: LocalMessage[]) => setMessages((list) => mergeMessages(list, rows)), []);

  const markRead = useCallback(() => {
    // .then() indispensable : une requête Supabase ne part que lorsqu'on attend son résultat.
    if (document.visibilityState === "visible") void supabase.rpc("mark_conversation_read", { conversation: id }).then();
  }, [supabase, id]);

  // Derniers messages : au chargement et à chaque reconnexion (comble les trous).
  const loadLatest = useCallback(async () => {
    const { data, error } = await supabase
      .from("messages").select("*").eq("conversation_id", id)
      .order("created_at", { ascending: false }).limit(PAGE);
    if (error) return setStatus((s) => (s === "ready" ? s : "error"));
    add(data as Message[]);
    setStatus((s) => {
      if (s !== "ready") setHasMore(data.length === PAGE);
      return "ready";
    });
    const other = await supabase
      .from("conversation_members").select("shared_read_at")
      .eq("conversation_id", id).eq("user_id", conversation.other_id).maybeSingle();
    setSeenAt(other.data?.shared_read_at ?? null);
    markRead();
  }, [supabase, id, conversation.other_id, add, markRead]);

  useEffect(() => {
    const filter = `conversation_id=eq.${id}`;
    const changes = supabase
      .channel(`db:${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, ({ new: row }) => {
        add([row as Message]);
        if (row.sender_id !== userId) {
          setTyping(false);
          markRead();
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter }, ({ new: row }) => add([row as Message]))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter }, ({ new: row }) => {
        if (row.user_id !== userId) setSeenAt(row.shared_read_at);
      })
      .subscribe((s) => {
        setConnected(s === "SUBSCRIBED");
        if (s === "SUBSCRIBED") void loadLatest();
      });

    let timer: ReturnType<typeof setTimeout>;
    const broadcast = supabase
      .channel(`conversation:${id}`, { config: { private: true } })
      .on("broadcast", { event: "typing" }, () => {
        setTyping(true);
        clearTimeout(timer);
        timer = setTimeout(() => setTyping(false), 3000);
      })
      .subscribe();
    typingChannel.current = broadcast;

    // Si le temps réel est indisponible, l'historique se charge quand même.
    const first = setTimeout(() => void loadLatest(), 1500);
    document.addEventListener("visibilitychange", markRead);
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearTimeout(timer);
      clearTimeout(first);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", markRead);
      typingChannel.current = null;
      void supabase.removeChannel(changes);
      void supabase.removeChannel(broadcast);
    };
  }, [supabase, id, userId, add, loadLatest, markRead]);

  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    // Accolades obligatoires : Chrome récent renvoie une promesse depuis scrollIntoView.
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId, typing]);

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest) return;
    const { data, error } = await supabase
      .from("messages").select("*").eq("conversation_id", id)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false }).limit(PAGE);
    if (error) return setError(t("Chargement impossible."));
    add(data as Message[]);
    setHasMore(data.length === PAGE);
  }

  const deliver = useCallback(async (message: LocalMessage) => {
    if (sending.current.has(message.id)) return;
    sending.current.add(message.id);
    add([{ ...message, state: "sending" }]);
    try {
      const attachment: Partial<Message> = {};
      if (message.file) {
        const path = `${id}/${userId}/${message.id}`;
        const upload = await supabase.storage.from("message-attachments").upload(path, message.file, { contentType: message.file.type });
        // « already exists » : envoi précédent interrompu après le téléversement.
        if (upload.error && !/exists/i.test(upload.error.message)) throw upload.error;
        Object.assign(attachment, {
          attachment_path: path,
          attachment_name: message.file.name.slice(0, 200),
          attachment_type: message.file.type,
          attachment_size: message.file.size,
        });
      }
      const { data, error } = await supabase
        .from("messages")
        .insert({ id: message.id, conversation_id: id, content: message.content, reply_to: message.reply_to, ...attachment })
        .select().single();
      // 23505 : déjà enregistré lors d'une tentative précédente.
      if (error?.code === "23505") await loadLatest();
      else if (error) throw error;
      else add([data as Message]);
    } catch {
      add([{ ...message, state: "failed" }]);
    } finally {
      sending.current.delete(message.id);
    }
  }, [supabase, id, userId, add, loadLatest]);

  // Renvoi automatique des messages en attente au retour du réseau.
  const pending = useRef<LocalMessage[]>([]);
  useEffect(() => {
    pending.current = messages.filter((m) => m.state === "failed");
  }, [messages]);
  useEffect(() => {
    if (online) pending.current.forEach((m) => void deliver(m));
  }, [online, deliver]);

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    const parsed = messageSchema.safeParse(draft);
    if (!parsed.success) return setError(t(parsed.error.issues[0].message));
    const content = parsed.data;
    if (!content && !file) return;
    setError("");
    if (editing) {
      const { data, error } = await supabase.from("messages").update({ content }).eq("id", editing.id).select().single();
      if (error) return setError(t("Modification impossible (limite : 15 minutes)."));
      add([data as Message]);
      setEditing(null);
      setDraft("");
      return;
    }
    const message: LocalMessage = {
      id: newId(), conversation_id: id, sender_id: userId, content, reply_to: replyTo?.id ?? null,
      attachment_path: null, attachment_name: file?.name ?? null, attachment_type: file?.type ?? null,
      attachment_size: file?.size ?? null, created_at: new Date().toISOString(), edited_at: null, deleted_at: null,
      file: file ?? undefined,
    };
    setDraft("");
    setFile(null);
    setReplyTo(null);
    void deliver(message);
  }

  async function remove(message: Message) {
    if (!window.confirm(t("Supprimer ce message pour tout le monde ?"))) return;
    const { data, error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", message.id).select().single();
    if (error) return setError(t("Suppression impossible."));
    if (message.attachment_path) await supabase.storage.from("message-attachments").remove([message.attachment_path]);
    add([data as Message]);
  }

  async function pick(chosen: File) {
    const problem = await checkFile(chosen, ATTACHMENT_TYPES, MAX_ATTACHMENT);
    setError(problem ? t(problem) : "");
    setFile(problem ? null : chosen);
  }

  async function search(text: string) {
    setQuery(text);
    const term = text.trim().replace(/[\\%_]/g, "\\$&");
    if (term.length < 2) return setFound([]);
    const { data } = await supabase
      .from("messages").select("*").eq("conversation_id", id).is("deleted_at", null)
      .ilike("content", `%${term}%`).order("created_at", { ascending: false }).limit(20);
    setFound((data ?? []) as Message[]);
  }

  function onType(value: string) {
    setDraft(value);
    // Au plus un signal toutes les 2 s, jamais enregistré en base.
    if (value && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now();
      void typingChannel.current?.send({ type: "broadcast", event: "typing", payload: {} });
    }
  }

  const byId = new Map(messages.map((m) => [m.id, m]));

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-3 py-2">
        <Link href="/messages" aria-label={t("Retour aux conversations")} className="p-2"><ArrowLeft aria-hidden /></Link>
        <Avatar name={conversation.display_name} path={conversation.avatar_path} online={otherOnline} />
        <Link href={`/u/${conversation.username}`} className="min-w-0 flex-1">
          <h1 className="truncate font-bold">{conversation.display_name}</h1>
          <p className="text-xs text-fg-soft" aria-live="polite">{typing ? t("écrit…") : otherOnline ? t("en ligne") : `@${conversation.username}`}</p>
        </Link>
        <Button variant="ghost" aria-label={t("Rechercher dans la conversation")} aria-expanded={query !== null} onClick={() => { setQuery(query === null ? "" : null); setFound([]); }}>
          <Search size={18} aria-hidden />
        </Button>
      </header>

      {query !== null && (
        <div className="max-h-60 space-y-2 overflow-y-auto border-b border-line p-3">
          <input autoFocus value={query} onChange={(e) => void search(e.target.value)} placeholder={t("Rechercher…")} aria-label={t("Texte recherché")} className={inputClass} />
          {found.map((m) => (
            <p key={m.id} className="rounded-xl bg-muted px-3 py-2 text-sm">
              <time className="block text-xs text-fg-soft">{new Date(m.created_at).toLocaleString("fr-FR")}</time>
              {m.content}
            </p>
          ))}
          {query.trim().length >= 2 && !found.length && <p className="text-sm text-fg-soft">{t("Aucun résultat.")}</p>}
        </div>
      )}

      {(!connected || !online) && status === "ready" && (
        <p role="status" className="bg-muted px-3 py-1 text-center text-xs">{t("Reconnexion au temps réel…")}</p>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto p-3" role="log" aria-label={t("Messages")}>
        {status === "loading" && <p role="status" className="text-center text-fg-soft">{t("Chargement…")}</p>}
        {status === "error" && (
          <div className="space-y-2 text-center">
            <Notice kind="error">{t("Impossible de charger les messages.")}</Notice>
            <Button onClick={() => void loadLatest()}>{t("Réessayer")}</Button>
          </div>
        )}
        {status === "ready" && !messages.length && <Empty title={t("Aucun message")}>{t("Dites bonjour !")}</Empty>}
        {hasMore && <div className="text-center"><Button variant="ghost" onClick={() => void loadOlder()}>{t("Messages précédents")}</Button></div>}
        {messages.map((m) => {
          const mine = m.sender_id === userId;
          const quoted = m.reply_to ? byId.get(m.reply_to) : null;
          const seen = mine && !m.state && seenAt !== null && Date.parse(seenAt) >= Date.parse(m.created_at);
          return (
            <article key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3 py-2 sm:max-w-[70%]", mine ? "rounded-br-sm bg-brand text-on-brand" : "rounded-bl-sm border border-line bg-surface")}>
                {m.reply_to && !m.deleted_at && (
                  <p className="mb-1 line-clamp-2 border-l-2 border-current pl-2 text-xs opacity-80">
                    {quoted ? quoted.deleted_at ? t("Message supprimé") : quoted.content || quoted.attachment_name : t("Réponse à un message plus ancien")}
                  </p>
                )}
                {m.deleted_at ? (
                  <p className="italic opacity-80">{t("Message supprimé")}</p>
                ) : (
                  <>
                    {m.attachment_path && <Attachment message={m} />}
                    {m.file && !m.attachment_path && <p className="text-sm">📎 {m.attachment_name}</p>}
                    {m.content && <p className="break-words whitespace-pre-wrap">{m.content}</p>}
                  </>
                )}
                <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] opacity-80">
                  {m.edited_at && !m.deleted_at && t(t("modifié · "))}
                  <time dateTime={m.created_at}>{new Date(m.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</time>
                  {mine && (m.state === "sending" ? <Clock size={12} aria-label={t("Envoi en cours")} /> : seen ? <CheckCheck size={14} aria-label={t("Vu")} /> : !m.state && <Check size={14} aria-label={t("Envoyé")} />)}
                </p>
              </div>
              {m.state === "failed" ? (
                <button type="button" className="text-xs text-danger underline" onClick={() => void deliver(m)}>{t("Non envoyé — réessayer")}</button>
              ) : (
                !m.deleted_at && !m.state && (
                  <div className="flex gap-4 px-1 text-xs text-fg-soft [&>button]:min-h-9">
                    {canPost && (
                      <button type="button" className="inline-flex items-center gap-1 py-1" onClick={() => { setReplyTo(m); setEditing(null); }}>
                        <Reply size={12} aria-hidden />{" "}{t("Répondre")}
                      </button>
                    )}
                    {mine && now - Date.parse(m.created_at) < EDIT_WINDOW && m.content && (
                      <button type="button" className="py-1" onClick={() => { setEditing(m); setReplyTo(null); setDraft(m.content); }}>{t("Modifier")}</button>
                    )}
                    {mine && <button type="button" className="py-1" onClick={() => void remove(m)}>{t("Supprimer")}</button>}
                  </div>
                )
              )}
            </article>
          );
        })}
        <div ref={bottom} />
      </div>

      <div className="border-t border-line bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {error && <div className="mb-2"><Notice kind="error">{error}</Notice></div>}
        {!canPost ? (
          <Notice>{t("Vous ne pouvez plus écrire dans cette conversation.")}</Notice>
        ) : (
          <form onSubmit={submit} className="space-y-2">
            {(replyTo || editing || file) && (
              <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {editing ? t("Modification du message") : replyTo ? t("Réponse à : {text}", { text: replyTo.content || replyTo.attachment_name || "" }) : ""}
                  {file && ` 📎 ${file.name}`}
                </span>
                <button type="button" aria-label={t("Annuler")} className="p-1" onClick={() => { if (editing) setDraft(""); setEditing(null); setReplyTo(null); setFile(null); }}>
                  <X size={16} aria-hidden />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input ref={picker} type="file" hidden accept={ATTACHMENT_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
              <Button variant="ghost" aria-label={t("Joindre un fichier (10 Mo maximum)")} disabled={!!editing} onClick={() => picker.current?.click()}>
                <Paperclip size={20} aria-hidden />
              </Button>
              <textarea
                value={draft} rows={1} maxLength={4000} aria-label={t("Votre message")} placeholder={t("Écrire un message")}
                className={cn(inputClass, "max-h-32 resize-none")}
                onChange={(e) => onType(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) void submit(e);
                }}
              />
              <Button type="submit" aria-label={t("Envoyer")} disabled={!draft.trim() && !file}><Send size={18} aria-hidden /></Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
