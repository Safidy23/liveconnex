"use client";

import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import { newId } from "@/lib/id";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";

type Kind = "audio" | "video";
type Person = Pick<ProfileSummary, "id" | "display_name" | "avatar_path">;
type Row = { id: string; caller_id: string; callee_id: string; kind: Kind; offer: string; answer: string | null; status: "ringing" | "accepted" | "ended" };
type Call = { id: string; kind: Kind; person: Person; phase: "outgoing" | "incoming" | "connecting" | "connected"; offer?: string; conversationId?: string };

const RING_MS = 45_000;
// STUN suffit sur la plupart des réseaux. Un serveur TURN (facultatif) est nécessaire
// pour certains réseaux mobiles ou d'entreprise.
const ICE: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  ...(process.env.NEXT_PUBLIC_TURN_URL
    ? [{ urls: process.env.NEXT_PUBLIC_TURN_URL.split(","), username: process.env.NEXT_PUBLIC_TURN_USERNAME, credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL }]
    : []),
];

const CallContext = createContext<(kind: Kind, person: Person, conversationId: string) => void>(() => {});
export const useCall = () => useContext(CallContext);

/** Attend les adresses réseau avant d'envoyer la description : un seul échange suffit. */
function gathered(peer: RTCPeerConnection) {
  return new Promise<void>((resolve) => {
    if (peer.iceGatheringState === "complete") return resolve();
    const done = () => {
      if (peer.iceGatheringState === "complete") resolve();
    };
    peer.addEventListener("icegatheringstatechange", done);
    setTimeout(resolve, 3000);
  });
}

const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function CallProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const t = useT();
  const [supabase] = useState(createClient);
  const [call, setCall] = useState<Call | null>(null);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const current = useRef<Call | null>(null);
  const peer = useRef<RTCPeerConnection | null>(null);
  const local = useRef<MediaStream | null>(null);
  const remote = useRef<MediaStream | null>(null);
  const started = useRef(0);
  const dismissed = useRef(new Set<string>());
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const localVideo = useRef<HTMLVideoElement>(null);

  const update = useCallback((next: Call | null) => {
    current.current = next;
    setCall(next);
  }, []);

  /** Ferme l'appel localement ; l'appelant inscrit aussi sa trace dans la conversation. */
  const close = useCallback((notify: boolean) => {
    const ended = current.current;
    if (!ended) return;
    dismissed.current.add(ended.id);
    update(null);
    peer.current?.close();
    local.current?.getTracks().forEach((track) => track.stop());
    peer.current = null;
    local.current = null;
    remote.current = null;
    if (notify) void supabase.from("calls").update({ status: "ended" }).eq("id", ended.id).then();
    if (ended.conversationId) {
      const icon = ended.kind === "video" ? "📹" : "📞";
      const lasted = started.current ? duration(Math.round((Date.now() - started.current) / 1000)) : "✖";
      void supabase.from("messages").insert({ conversation_id: ended.conversationId, content: `${icon} ${lasted}` }).then();
    }
    started.current = 0;
  }, [supabase, update]);

  const activeId = () => current.current?.id;

  /** Appel qui n'a pas pu partir : rien à inscrire dans la conversation. */
  function forgetTrace() {
    if (current.current) current.current.conversationId = undefined;
  }

  async function prepare(kind: Kind) {
    local.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" ? { facingMode: "user" } : false });
    const connection = new RTCPeerConnection({ iceServers: ICE });
    local.current.getTracks().forEach((track) => connection.addTrack(track, local.current!));
    let lost: ReturnType<typeof setTimeout>;
    connection.ontrack = (event) => {
      remote.current = event.streams[0];
      if (remoteVideo.current) remoteVideo.current.srcObject = remote.current;
    };
    connection.onconnectionstatechange = () => {
      clearTimeout(lost);
      const state = connection.connectionState;
      if (state === "connected" && current.current) {
        started.current ||= Date.now();
        update({ ...current.current, phase: "connected" });
      }
      if (state === "failed") {
        setError(t("Connexion impossible entre les deux appareils."));
        close(true);
      }
      if (state === "disconnected") lost = setTimeout(() => close(true), 10_000);
    };
    peer.current = connection;
    setMuted(false);
    setCameraOff(false);
    setSeconds(0);
    return connection;
  }

  const start = useCallback(async (kind: Kind, person: Person, conversationId: string) => {
    if (current.current) return;
    setError("");
    const id = newId();
    update({ id, kind, person, phase: "outgoing", conversationId });
    try {
      const connection = await prepare(kind);
      await connection.setLocalDescription(await connection.createOffer());
      await gathered(connection);
      if (activeId() !== id) return;
      const { error } = await supabase.from("calls").insert({ id, callee_id: person.id, kind, offer: connection.localDescription!.sdp });
      if (error) {
        setError(t(error.code === "PGRST205" ? "Les appels ne sont pas encore activés." : "Appel impossible."));
        forgetTrace();
        close(false);
      }
    } catch {
      setError(t("Micro ou caméra indisponible : autorisez l’accès dans le navigateur."));
      forgetTrace();
      close(false);
    }
    // prepare ne dépend que de références stables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, update, close, t]);

  async function answer() {
    const incoming = current.current;
    if (!incoming?.offer) return;
    update({ ...incoming, phase: "connecting" });
    try {
      const connection = await prepare(incoming.kind);
      await connection.setRemoteDescription({ type: "offer", sdp: incoming.offer });
      await connection.setLocalDescription(await connection.createAnswer());
      await gathered(connection);
      const { data, error } = await supabase
        .from("calls").update({ status: "accepted", answer: connection.localDescription!.sdp })
        .eq("id", incoming.id).eq("status", "ringing").select("id");
      if (error || !data.length) close(false);
    } catch {
      setError(t("Micro ou caméra indisponible : autorisez l’accès dans le navigateur."));
      close(true);
    }
  }

  // Appels entrants : temps réel, avec une vérification périodique en secours.
  useEffect(() => {
    let stopped = false;
    async function look() {
      if (current.current || stopped) return;
      const { data, error } = await supabase
        .from("calls").select("id, caller_id, kind, offer")
        .eq("callee_id", userId).eq("status", "ringing")
        .gt("created_at", new Date(Date.now() - 2 * 60_000).toISOString())
        .order("created_at", { ascending: false }).limit(1);
      // Table absente : les appels ne sont pas activés, inutile d'insister.
      if (error?.code === "PGRST205") return clearInterval(timer);
      const row = data?.[0] as Row | undefined;
      if (!row || dismissed.current.has(row.id)) return;
      const who = await supabase.from("profiles").select("id, display_name, avatar_path").eq("id", row.caller_id).maybeSingle();
      if (stopped || current.current || !who.data) return;
      update({ id: row.id, kind: row.kind, offer: row.offer, person: who.data as Person, phase: "incoming" });
    }
    const timer = setInterval(() => void look(), 4000);
    const channel = supabase
      .channel(`calls:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "calls", filter: `callee_id=eq.${userId}` }, () => void look())
      .subscribe();
    void look();
    return () => {
      stopped = true;
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, update]);

  // Suivi de l'appel en cours : réponse, refus, raccrochage.
  const callId = call?.id;
  useEffect(() => {
    if (!callId) return;
    async function check() {
      const { data } = await supabase.from("calls").select("status, answer").eq("id", callId).limit(1);
      const row = data?.[0] as Pick<Row, "status" | "answer"> | undefined;
      const active = current.current;
      if (!row || !active || active.id !== callId) return;
      if (row.status === "ended") return close(false);
      if (row.status !== "accepted") return;
      // Décroché sur un autre onglet ou appareil.
      if (active.phase === "incoming") return close(false);
      if (active.phase === "outgoing" && row.answer && peer.current?.signalingState === "have-local-offer") {
        update({ ...active, phase: "connecting" });
        await peer.current.setRemoteDescription({ type: "answer", sdp: row.answer });
      }
    }
    const timer = setInterval(() => void check(), 2000);
    const channel = supabase
      .channel(`call:${callId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls", filter: `id=eq.${callId}` }, () => void check())
      .subscribe();
    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, callId, close, update]);

  // Sans réponse après 45 s, l'appel s'arrête ; vibration tant que le téléphone sonne.
  const phase = call?.phase;
  useEffect(() => {
    if (phase !== "outgoing" && phase !== "incoming") return;
    const limit = setTimeout(() => close(true), RING_MS);
    const ring = phase === "incoming" ? setInterval(() => navigator.vibrate?.(400), 1500) : undefined;
    return () => {
      clearTimeout(limit);
      clearInterval(ring);
    };
  }, [phase, callId, close]);

  useEffect(() => {
    if (phase !== "connected") return;
    const clock = setInterval(() => setSeconds(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(clock);
  }, [phase]);

  useEffect(() => {
    if (localVideo.current) localVideo.current.srcObject = local.current;
    if (remoteVideo.current) remoteVideo.current.srcObject = remote.current;
  }, [phase, callId]);

  useEffect(() => () => close(true), [close]);

  function toggle(kind: "audio" | "video") {
    const off = kind === "audio" ? !muted : !cameraOff;
    local.current?.getTracks().filter((track) => track.kind === kind).forEach((track) => (track.enabled = !off));
    (kind === "audio" ? setMuted : setCameraOff)(off);
  }

  const round = "grid size-16 place-items-center rounded-full text-white active:scale-95";
  const video = call?.kind === "video";

  return (
    <CallContext.Provider value={start}>
      {children}
      {error && !call && (
        <div role="alert" className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-danger bg-surface p-3 text-sm text-danger shadow-lg">
          <span className="flex-1">{error}</span>
          <button type="button" className="min-h-10 px-2 font-bold" onClick={() => setError("")}>{t("Fermer")}</button>
        </div>
      )}
      {call && (
        <div role="dialog" aria-modal="true" aria-label={t(video ? "Appel vidéo" : "Appel vocal")} className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#1b100c] p-6 pb-[max(2rem,env(safe-area-inset-bottom))] text-white">
          <video ref={remoteVideo} autoPlay playsInline className={video && phase === "connected" ? "absolute inset-0 size-full object-cover" : "absolute size-0"} />
          {video && phase !== "incoming" && (
            <video ref={localVideo} autoPlay playsInline muted className={cn("absolute top-4 right-4 z-10 h-40 w-28 -scale-x-100 rounded-2xl border border-white/30 object-cover", cameraOff && "invisible")} />
          )}
          <div className={cn("relative mt-10 flex flex-col items-center gap-3 text-center", video && phase === "connected" && "mt-0 self-start rounded-2xl bg-black/50 px-4 py-2")}>
            {!(video && phase === "connected") && <Avatar name={call.person.display_name} path={call.person.avatar_path} size={112} />}
            <p className="text-2xl font-bold">{call.person.display_name}</p>
            <p role="status" className="text-white/80 tabular-nums">
              {phase === "connected" ? duration(seconds)
                : phase === "outgoing" ? t("Appel en cours…")
                : phase === "connecting" ? t("Connexion…")
                : t(video ? "Appel vidéo entrant" : "Appel vocal entrant")}
            </p>
          </div>
          <div className="relative flex items-center gap-6">
            {phase === "incoming" ? (
              <>
                <button type="button" aria-label={t("Refuser")} className={cn(round, "bg-red-600")} onClick={() => close(true)}><PhoneOff aria-hidden /></button>
                <button type="button" aria-label={t("Accepter")} className={cn(round, "animate-pulse bg-green-600")} onClick={() => void answer()}>
                  {video ? <Video aria-hidden /> : <Phone aria-hidden />}
                </button>
              </>
            ) : (
              <>
                <button type="button" aria-label={t("Micro")} aria-pressed={muted} className={cn(round, muted ? "bg-white text-black!" : "bg-white/20")} onClick={() => toggle("audio")}>
                  {muted ? <MicOff aria-hidden /> : <Mic aria-hidden />}
                </button>
                <button type="button" aria-label={t("Raccrocher")} className={cn(round, "bg-red-600")} onClick={() => close(true)}><PhoneOff aria-hidden /></button>
                {video && (
                  <button type="button" aria-label={t("Caméra")} aria-pressed={cameraOff} className={cn(round, cameraOff ? "bg-white text-black!" : "bg-white/20")} onClick={() => toggle("video")}>
                    {cameraOff ? <VideoOff aria-hidden /> : <Video aria-hidden />}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
}
