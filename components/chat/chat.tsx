"use client";

import { Archive, ArchiveRestore, ArrowLeft, AtSign, CalendarClock, Clock, ImageIcon, Mic, MoreHorizontal, MoreVertical, Palette, Paperclip, Phone, Reply, Search, Send, Smile, Star, Trash2, UsersRound, Video, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { archiveConversation, clearConversation } from "./conversation-actions";
import { DeleteSheet } from "./delete-sheet";
import { toggleFavorite, useFavorites } from "@/lib/favorites-client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, cn, Empty, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useLive } from "@/hooks/use-live";
import { useOnline } from "@/hooks/use-online";
import { usePresence } from "@/hooks/use-presence";
import { createClient } from "@/lib/supabase/client";
import { ATTACHMENT_TYPES, checkFile, MAX_ATTACHMENT, messageSchema } from "@/lib/validations";
import type { ConversationSummary, Message, ProfileSummary } from "@/types/database";
import { Attachment } from "./attachment";
import { NicknameDialog } from "./nickname-dialog";
import { ThemeDialog, type ChatTheme } from "./theme-dialog";
import { ScheduledList, SchedulePicker, useScheduled } from "./scheduled";
import { mergeMessages, type LocalMessage } from "./merge";
import { newId } from "@/lib/id";
import { useLocale, useT } from "@/lib/i18n/client";
import { RichText } from "@/components/ui/rich-text";
import { useCall } from "@/components/call/call-provider";
import { formatDate } from "@/lib/i18n";
import { VoiceRecorder, voiceType } from "./voice-recorder";

const PAGE = 30;
const EDIT_WINDOW = 15 * 60 * 1000;
const GROUP_WINDOW = 5 * 60 * 1000;
const REACTIONS = ["❤️", "😂", "😮", "😢", "😡", "👍"];
const EMOJIS = ["😀", "😂", "😍", "🥰", "😘", "😎", "🤔", "😴", "😢", "😭", "😡", "🥳", "👍", "👎", "👏", "🙏", "💪", "👋", "❤️", "💔", "🔥", "🎉", "✨", "💯"];

const TOOL = "w-11 shrink-0 px-0!";
const MENU = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted";

type Reaction = { message_id: string; user_id: string; emoji: string };

const CALL = /^(📞|📹) (✖|\d+:\d\d)$/u;

export function Chat({ userId, conversation, canPost: allowed, members, me, archived }: {
  userId: string;
  me: ProfileSummary;
  conversation: ConversationSummary;
  canPost: boolean;
  /** Renseigné pour un groupe. */
  members?: ProfileSummary[];
  archived: boolean;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const favorites = useFavorites();
  const group = !!members;
  const [canPost, setCanPost] = useState(allowed);
  const [nicknames, setNicknames] = useState<Record<string, string>>({});
  const nicknameDialog = useRef<HTMLDialogElement>(null);
  const themeDialog = useRef<HTMLDialogElement>(null);
  const [look, setLook] = useState<ChatTheme>({ theme: null, wallpaper: null });
  const [wallpaper, setWallpaper] = useState<{ path: string; url: string } | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const title = nicknames[conversation.other_id] ?? conversation.display_name;
  const participants = members ?? [{ id: conversation.other_id, username: conversation.username, display_name: conversation.display_name, avatar_path: conversation.avatar_path }, me];
  const people = new Map(members?.map((m) => [m.id, m]));
  const t = useT();
  const locale = useLocale();
  const call = useCall();
  // null : table absente, les réactions sont masquées.
  const [reactions, setReactions] = useState<Reaction[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [emojis, setEmojis] = useState(false);
  const [recording, setRecording] = useState(false);
  const canRecord = useSyncExternalStore(() => () => {}, () => !!voiceType() && !!navigator.mediaDevices, () => false);
  const photos = useRef<HTMLInputElement>(null);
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
  const input = useRef<HTMLTextAreaElement>(null);
  const sending = useRef(new Set<string>());
  const id = conversation.id;

  const add = useCallback((rows: LocalMessage[]) => setMessages((list) => mergeMessages(list, rows)), []);

  const markRead = useCallback(() => {
    // .then() indispensable : une requête Supabase ne part que lorsqu'on attend son résultat.
    if (document.visibilityState === "visible") void supabase.rpc("mark_conversation_read", { conversation: id }).then();
  }, [supabase, id]);

  // Un admin peut fermer le groupe ou changer mon rôle pendant que la discussion est ouverte.
  useLive(group ? ["conversations"] : [], () => {
    void supabase.rpc("can_post", { conversation: id }).then(({ data, error }) => {
      if (!error) setCanPost(data === true);
    });
  }, 10_000);

  const loadNicknames = useCallback(async () => {
    const { data, error } = await supabase.from("conversation_nicknames").select("user_id, nickname").eq("conversation_id", id);
    if (!error) setNicknames(Object.fromEntries(data.map((n) => [n.user_id, n.nickname])));
  }, [supabase, id]);

  const loadTheme = useCallback(async () => {
    // « * » : les colonnes du thème sont absentes avant leur migration.
    const { data } = await supabase.from("conversations").select("*").eq("id", id).maybeSingle();
    if (data) setLook({ theme: data.theme ?? null, wallpaper: data.wallpaper_path ?? null });
  }, [supabase, id]);

  useEffect(() => {
    const path = look.wallpaper;
    if (!path) return;
    void supabase.storage.from("chat-themes").createSignedUrl(path, 3600).then(({ data }) => {
      if (data) setWallpaper({ path, url: data.signedUrl });
    });
  }, [supabase, look.wallpaper]);

  const loadReactions = useCallback(async () => {
    const { data, error } = await supabase
      .from("message_reactions").select("message_id, user_id, emoji, messages!inner(conversation_id)")
      .eq("messages.conversation_id", id);
    if (!error) setReactions(data as Reaction[]);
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
    // Pas d'accusé « vu » dans les groupes.
    if (conversation.other_id) {
      const other = await supabase
        .from("conversation_members").select("shared_read_at")
        .eq("conversation_id", id).eq("user_id", conversation.other_id).maybeSingle();
      setSeenAt(other.data?.shared_read_at ?? null);
    }
    markRead();
    void loadReactions();
    void loadNicknames();
    void loadTheme();
  }, [supabase, id, conversation.other_id, add, markRead, loadReactions, loadNicknames, loadTheme]);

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
        if (row.user_id === conversation.other_id) setSeenAt(row.shared_read_at);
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
      .on("broadcast", { event: "reaction" }, () => void loadReactions())
      .on("broadcast", { event: "nickname" }, () => void loadNicknames())
      .on("broadcast", { event: "theme" }, () => void loadTheme())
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
  }, [supabase, id, userId, conversation.other_id, add, loadLatest, loadReactions, loadNicknames, loadTheme, markRead]);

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

  const [scheduling, setScheduling] = useState(false);
  const scheduled = useScheduled(id, loadLatest);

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

  async function leave(action: () => Promise<string | null>) {
    const problem = await action();
    if (problem) return setError(t(problem));
    router.push("/messages");
  }

  async function remove(message: Message) {
    if (!window.confirm(t("Supprimer ce message pour tout le monde ?"))) return;
    const { data, error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", message.id).select().single();
    if (error) return setError(t("Suppression impossible."));
    if (message.attachment_path) await supabase.storage.from("message-attachments").remove([message.attachment_path]);
    add([data as Message]);
  }

  async function react(message: Message, emoji: string) {
    const mine = reactions?.find((r) => r.message_id === message.id && r.user_id === userId);
    setSelected(null);
    const removed = mine ? await supabase.from("message_reactions").delete().eq("message_id", message.id).eq("user_id", userId) : null;
    const added = mine?.emoji === emoji ? null : await supabase.from("message_reactions").insert({ message_id: message.id, emoji });
    if (removed?.error || added?.error) setError(t("Action impossible."));
    await loadReactions();
    void typingChannel.current?.send({ type: "broadcast", event: "reaction", payload: {} });
  }

  /** Envoi direct (« 👍 » rapide ou message vocal). */
  function sendNow(content: string, attached?: File) {
    setError("");
    void deliver({
      id: newId(), conversation_id: id, sender_id: userId, content, reply_to: replyTo?.id ?? null,
      attachment_path: null, attachment_name: attached?.name ?? null, attachment_type: attached?.type ?? null,
      attachment_size: attached?.size ?? null, created_at: new Date().toISOString(), edited_at: null, deleted_at: null,
      file: attached,
    });
    setReplyTo(null);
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

  // Trace d'un appel : « 📞 1:23 » ou « 📹 ✖ ».
  const callText = (content: string) => {
    const [icon, lasted] = content.split(" ");
    const video = icon === "📹";
    return lasted === "✖"
      ? `${icon} ${t(video ? "Appel vidéo manqué" : "Appel vocal manqué")}`
      : `${icon} ${t(video ? "Appel vidéo" : "Appel vocal")} · ${lasted}`;
  };
  const byId = new Map(messages.map((m) => [m.id, m]));
  const nameOf = (sender: string) => (sender === userId ? t("Vous") : nicknames[sender] ?? (group ? people.get(sender)?.display_name : conversation.display_name) ?? t("Membre"));
  const startReply = (message: Message) => {
    setReplyTo(message);
    setEditing(null);
    setSelected(null);
    input.current?.focus();
  };
  const day = (date: string) => formatDate(locale, date, "full");
  const time = (date: string) => new Date(date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const lastSeen = seenAt === null ? undefined : [...messages].reverse().find((m) => m.sender_id === userId && !m.state && Date.parse(seenAt) >= Date.parse(m.created_at))?.id;

  return (
    <div className="flex h-dvh flex-col" data-chat-theme={look.theme ?? undefined}>
      <header className="flex items-center gap-3 border-b border-line bg-surface px-3 py-2">
        <Link href="/messages" aria-label={t("Retour aux conversations")} className="p-2"><ArrowLeft aria-hidden /></Link>
        {group && !conversation.avatar_path ? (
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-white"><UsersRound size={20} aria-hidden /></span>
        ) : (
          <Avatar name={title} path={conversation.avatar_path} online={otherOnline} />
        )}
        <Link href={group ? `/groups/${id}` : `/u/${conversation.username}`} className="min-w-0 flex-1">
          <h1 className="truncate font-bold">{title}</h1>
          <p className="text-xs text-fg-soft" aria-live="polite">{typing ? t("écrit…") : group ? t("{count} membres", { count: people.size }) : otherOnline ? t("en ligne") : `@${conversation.username}`}</p>
        </Link>
        {canPost && !group && (["audio", "video"] as const).map((kind) => (
          <Button key={kind} variant="ghost" className="w-11 px-0! text-brand!" aria-label={t(kind === "audio" ? "Appel vocal" : "Appel vidéo")}
            onClick={() => call(kind, { id: conversation.other_id, display_name: title, avatar_path: conversation.avatar_path }, id)}>
            {kind === "audio" ? <Phone size={20} aria-hidden /> : <Video size={20} aria-hidden />}
          </Button>
        ))}
        <details ref={menu} className="relative">
          <summary aria-label={t("Plus d’actions")} className="grid size-11 cursor-pointer list-none place-items-center rounded-full hover:bg-muted [&::-webkit-details-marker]:hidden">
            <MoreVertical size={20} aria-hidden />
          </summary>
          <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-line bg-surface p-1 shadow-lg">
            <button type="button" className={MENU} onClick={() => { menu.current!.open = false; setQuery(query === null ? "" : null); setFound([]); }}>
              <Search size={18} aria-hidden />{t("Rechercher")}
            </button>
            <button type="button" className={MENU} onClick={() => { menu.current!.open = false; nicknameDialog.current?.showModal(); }}>
              <AtSign size={18} aria-hidden />{t("Pseudos")}
            </button>
            <button type="button" className={MENU} onClick={() => { menu.current!.open = false; themeDialog.current?.showModal(); }}>
              <Palette size={18} aria-hidden />{t("Thème")}
            </button>
            <button type="button" className={MENU} onClick={() => { menu.current!.open = false; void leave(() => archiveConversation(id, !archived)); }}>
              {archived ? <ArchiveRestore size={18} aria-hidden /> : <Archive size={18} aria-hidden />}
              {t(archived ? "Désarchiver" : "Archiver")}
            </button>
            <button type="button" className={cn(MENU, "text-danger")} onClick={() => { menu.current!.open = false; setDeleting(true); }}>
              <Trash2 size={18} aria-hidden />{t("Supprimer la discussion")}
            </button>
            {group && (
              <Link href={`/groups/${id}`} className={MENU}><UsersRound size={18} aria-hidden />{t("Infos du groupe")}</Link>
            )}
          </div>
        </details>
        {deleting && (
          <DeleteSheet name={title} avatarPath={conversation.avatar_path} group={!!members} onClose={() => setDeleting(false)}
            onDelete={() => void leave(() => clearConversation(id))}
            onArchive={archived ? undefined : () => void leave(() => archiveConversation(id, true))} />
        )}
        <NicknameDialog ref={nicknameDialog} conversationId={id} people={participants} nicknames={nicknames}
          onSaved={(who, nickname) => {
            setNicknames((all) => Object.fromEntries(Object.entries({ ...all, [who]: nickname }).filter(([, value]) => value)));
            void typingChannel.current?.send({ type: "broadcast", event: "nickname", payload: {} });
          }} />
      </header>
      <ThemeDialog ref={themeDialog} conversationId={id} value={look}
        onSaved={(next) => {
          setLook(next);
          void typingChannel.current?.send({ type: "broadcast", event: "theme", payload: {} });
        }} />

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

      {/* Le voile sur la photo garde les textes lisibles. */}
      <div className="flex-1 overflow-y-auto bg-cover bg-center p-3" role="log" aria-label={t("Messages")}
        style={{ backgroundImage: look.wallpaper && wallpaper?.path === look.wallpaper
          ? `linear-gradient(color-mix(in srgb, var(--bg) 55%, transparent), color-mix(in srgb, var(--bg) 55%, transparent)), url("${wallpaper.url}")`
          : "var(--chat-bg, none)" }}>
        {status === "loading" && <p role="status" className="text-center text-fg-soft">{t("Chargement…")}</p>}
        {status === "error" && (
          <div className="space-y-2 text-center">
            <Notice kind="error">{t("Impossible de charger les messages.")}</Notice>
            <Button onClick={() => void loadLatest()}>{t("Réessayer")}</Button>
          </div>
        )}
        {status === "ready" && !messages.length && <Empty title={t("Aucun message")}>{t("Dites bonjour !")}</Empty>}
        {hasMore && <div className="text-center"><Button variant="ghost" onClick={() => void loadOlder()}>{t("Messages précédents")}</Button></div>}
        {messages.map((m, index) => {
          const mine = m.sender_id === userId;
          const quoted = m.reply_to ? byId.get(m.reply_to) : null;
          const previous = messages[index - 1];
          const next = messages[index + 1];
          const newDay = !previous || day(previous.created_at) !== day(m.created_at);
          // Dernier d'une série du même auteur : avatar et heure.
          const last = !next || next.sender_id !== m.sender_id || Date.parse(next.created_at) - Date.parse(m.created_at) > GROUP_WINDOW;
          const open = selected === m.id;
          const usable = !m.deleted_at && !m.state;
          const mineReaction = reactions?.find((r) => r.message_id === m.id && r.user_id === userId)?.emoji;
          const shown = m.deleted_at ? [] : (reactions ?? []).filter((r) => r.message_id === m.id);
          const toggle = () => setSelected(open ? null : m.id);
          const author = group ? people.get(m.sender_id) : conversation;
          const authorName = nicknames[m.sender_id] ?? author?.display_name ?? t("Membre");
          const first = newDay || !previous || previous.sender_id !== m.sender_id;
          return (
            <article key={m.id} id={`m-${m.id}`} className={cn("flex flex-col", mine ? "items-end" : "items-start", last ? "pb-2" : "pb-0.5")}>
              {newDay && <p className="w-full py-3 text-center text-xs font-semibold text-fg-soft first-letter:uppercase">{day(m.created_at)}</p>}
              {open && usable && reactions && (canPost || group) && (
                <div role="group" aria-label={t("Réagir")} className="mb-1 flex gap-1 rounded-full border border-line bg-surface px-2 py-1 shadow-lg">
                  {REACTIONS.map((emoji) => (
                    <button key={emoji} type="button" aria-pressed={mineReaction === emoji} onClick={() => void react(m, emoji)} className={cn("grid size-10 place-items-center rounded-full text-2xl transition active:scale-125", mineReaction === emoji && "bg-brand/12")}>
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              {group && !mine && first && <p className="px-10 pb-0.5 text-xs font-semibold text-fg-soft">{authorName}</p>}
              <div className={cn("group flex max-w-full items-end gap-2", mine && "flex-row-reverse")}>
                {!mine && <span className="w-7 shrink-0">{last && <Avatar name={authorName} path={author?.avatar_path} size={28} />}</span>}
                <div
                  onClick={(e) => usable && !(e.target as HTMLElement).closest("a, audio, video") && toggle()}
                  className={cn("max-w-[75vw] rounded-3xl px-4 py-2 sm:max-w-md", mine ? "bg-brand text-on-brand" : "bg-muted", shown.length > 0 && "mb-2")}
                >
                  {m.reply_to && !m.deleted_at && (
                    <button type="button" disabled={!quoted} className="mb-1 block w-full border-l-2 border-current pl-2 text-left text-xs opacity-80"
                      onClick={(e) => { e.stopPropagation(); document.getElementById(`m-${m.reply_to}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>
                      {quoted && <strong className="block">{nameOf(quoted.sender_id)}</strong>}
                      <span className="line-clamp-2">{quoted ? quoted.deleted_at ? t("Message supprimé") : quoted.content || quoted.attachment_name : t("Réponse à un message plus ancien")}</span>
                    </button>
                  )}
                  {m.deleted_at ? (
                    <p className="italic opacity-80">{t("Message supprimé")}</p>
                  ) : (
                    <>
                      {m.attachment_path && <Attachment message={m} />}
                      {m.file && !m.attachment_path && <p className="text-sm">📎 {m.attachment_name}</p>}
                      {m.content && <p className="break-words whitespace-pre-wrap">{CALL.test(m.content) ? callText(m.content) : <RichText text={m.content} />}</p>}
                    </>
                  )}
                  {shown.length > 0 && (
                    <p className="-mb-4 flex justify-end">
                      <span className="rounded-full border border-line bg-surface px-1.5 text-sm text-fg shadow">
                        {[...new Set(shown.map((r) => r.emoji))].join("")}{shown.length > 1 && " " + shown.length}
                      </span>
                    </p>
                  )}
                </div>
                {usable && canPost && (
                  <button type="button" aria-label={t("Répondre")} onClick={() => startReply(m)} className="-mx-1 grid size-8 shrink-0 place-items-center self-center rounded-full text-fg-soft opacity-60 hover:bg-muted hover:opacity-100">
                    <Reply size={16} aria-hidden />
                  </button>
                )}
                {usable && (
                  <button type="button" aria-label={t("Actions du message")} aria-expanded={open} onClick={toggle} className="grid size-8 shrink-0 place-items-center self-center rounded-full text-fg-soft opacity-40 hover:bg-muted focus:opacity-100 group-hover:opacity-100">
                    <MoreHorizontal size={16} aria-hidden />
                  </button>
                )}
              </div>
              {(open || last || favorites.message.has(m.id)) && (
                <p className="mt-0.5 flex items-center gap-1 px-9 text-[11px] text-fg-soft">
                  {favorites.message.has(m.id) && <Star size={11} fill="currentColor" className="text-amber-500" aria-label={t("Favori")} />}
                  {m.edited_at && !m.deleted_at && t("modifié · ")}
                  <time dateTime={m.created_at}>{time(m.created_at)}</time>
                  {mine && m.state === "sending" && <Clock size={12} aria-label={t("Envoi en cours")} />}
                  {mine && !m.state && next === undefined && m.id !== lastSeen && <span>· {t("Envoyé")}</span>}
                </p>
              )}
              {m.id === lastSeen && (
                <span className="mt-0.5 flex items-center gap-1 text-[11px] text-fg-soft">
                  {t("Vu")} <Avatar name={conversation.display_name} path={conversation.avatar_path} size={16} />
                </span>
              )}
              {m.state === "failed" && (
                <button type="button" className="text-xs text-danger underline" onClick={() => void deliver(m)}>{t("Non envoyé — réessayer")}</button>
              )}
              {open && usable && (
                <div className="flex gap-4 px-9 text-sm font-semibold text-fg-soft [&>button]:min-h-10">
                  {canPost && (
                    <button type="button" className="inline-flex items-center gap-1" onClick={() => startReply(m)}>
                      <Reply size={14} aria-hidden />{t("Répondre")}
                    </button>
                  )}
                  {canPost && mine && now - Date.parse(m.created_at) < EDIT_WINDOW && m.content && (
                    <button type="button" onClick={() => { setEditing(m); setReplyTo(null); setDraft(m.content); setSelected(null); }}>{t("Modifier")}</button>
                  )}
                  <button type="button" className="inline-flex items-center gap-1" aria-pressed={favorites.message.has(m.id)}
                    onClick={() => void toggleFavorite("message", m.id).then((problem) => setError(problem ? t(problem) : ""))}>
                    <Star size={14} aria-hidden fill={favorites.message.has(m.id) ? "currentColor" : "none"} />{t(favorites.message.has(m.id) ? "Retirer" : "Favori")}
                  </button>
                  {mine && <button type="button" className="text-danger" onClick={() => void remove(m)}>{t("Supprimer")}</button>}
                </div>
              )}
            </article>
          );
        })}
        <div ref={bottom} />
      </div>

      <div className="border-t border-line bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {error && <div className="mb-2"><Notice kind="error">{error}</Notice></div>}
        {!canPost ? (
          <Notice>{t(group ? "Seuls les admins peuvent envoyer des messages." : "Vous ne pouvez plus écrire dans cette conversation.")}</Notice>
        ) : (
          <form onSubmit={submit} className="space-y-2">
            <ScheduledList pending={scheduled.pending} onChanged={() => void scheduled.reload()} />
            {scheduling && !editing && !file && (
              <SchedulePicker conversationId={id} content={draft} onClose={() => setScheduling(false)}
                onDone={() => { setScheduling(false); setDraft(""); setReplyTo(null); void scheduled.reload(); }} />
            )}
            {(replyTo || editing || file) && (
              <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {editing ? t("Modification du message") : replyTo ? `${replyTo.sender_id === userId ? t("Réponse à vous-même") : t("Réponse à {name}", { name: nameOf(replyTo.sender_id) })} : ${replyTo.content || replyTo.attachment_name || ""}` : ""}
                  {file && ` 📎 ${file.name}`}
                </span>
                <button type="button" aria-label={t("Annuler")} className="p-1" onClick={() => { if (editing) setDraft(""); setEditing(null); setReplyTo(null); setFile(null); }}>
                  <X size={16} aria-hidden />
                </button>
              </div>
            )}
            {recording ? (
              <VoiceRecorder
                onSend={(voice) => sendNow("", voice)}
                onCancel={() => setRecording(false)}
                onError={() => { setRecording(false); setError(t("Micro indisponible : autorisez-le dans le navigateur.")); }}
              />
            ) : (
              <div className="flex items-end gap-1">
                <input ref={picker} type="file" hidden accept={ATTACHMENT_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
                <input ref={photos} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
                {!draft && (
                  <>
                    <Button variant="ghost" className={TOOL} aria-label={t("Joindre un fichier (10 Mo maximum)")} disabled={!!editing} onClick={() => picker.current?.click()}>
                      <Paperclip size={20} aria-hidden />
                    </Button>
                    <Button variant="ghost" className={TOOL} aria-label={t("Envoyer une photo")} disabled={!!editing} onClick={() => photos.current?.click()}>
                      <ImageIcon size={20} aria-hidden />
                    </Button>
                    {canRecord && (
                      <Button variant="ghost" className={TOOL} aria-label={t("Message vocal")} disabled={!!editing} onClick={() => setRecording(true)}>
                        <Mic size={20} aria-hidden />
                      </Button>
                    )}
                  </>
                )}
                <textarea
                  ref={input} value={draft} rows={1} maxLength={4000} aria-label={t("Votre message")} placeholder="Aa"
                  className={cn(inputClass, "max-h-32 min-w-0 flex-1 resize-none rounded-3xl")}
                  onChange={(e) => onType(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) void submit(e);
                  }}
                />
                <Button variant="ghost" className={TOOL} aria-label={t("Emojis")} aria-expanded={emojis} onClick={() => setEmojis(!emojis)}>
                  <Smile size={20} aria-hidden />
                </Button>
                {draft.trim() && !file && !editing && (
                  <Button variant="ghost" className={TOOL} aria-label={t("Programmer le message")} aria-expanded={scheduling} onClick={() => setScheduling(!scheduling)}>
                    <CalendarClock size={20} aria-hidden />
                  </Button>
                )}
                {draft.trim() || file || editing ? (
                  <Button type="submit" className={TOOL} aria-label={t("Envoyer")} disabled={!draft.trim() && !file}><Send size={18} aria-hidden /></Button>
                ) : (
                  <Button variant="ghost" className={cn(TOOL, "text-2xl")} aria-label={t("Envoyer un « j’aime »")} onClick={() => sendNow("👍")}>👍</Button>
                )}
              </div>
            )}
            {emojis && !recording && (
              <div className="grid grid-cols-8 gap-1">
                {EMOJIS.map((emoji) => (
                  <button key={emoji} type="button" className="min-h-10 rounded-lg text-2xl hover:bg-muted" onClick={() => onType(draft + emoji)}>{emoji}</button>
                ))}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
