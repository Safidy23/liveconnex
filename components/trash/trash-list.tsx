"use client";

import { FileText, MessageSquare, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { DeleteSheet } from "@/components/chat/delete-sheet";
import { Card, cn, Empty, Notice } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";

export type TrashItem = { kind: "post" | "chat"; id: string; title: string; image?: string; daysLeft: number };

const FILTERS = [["all", "Tout"], ["post", "Publications"], ["chat", "Discussions"]] as const;
const ACTION = "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold transition active:scale-95 disabled:opacity-50";

export function TrashList({ initial }: { initial: TrashItem[] }) {
  const t = useT();
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [leaving, setLeaving] = useState<string[]>([]);
  const [asking, setAsking] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState("");
  const shown = items.filter((i) => filter === "all" || i.kind === filter);

  async function restore(item: TrashItem) {
    const { error } = await createClient().rpc(item.kind === "post" ? "restore_post" : "restore_conversation", item.kind === "post" ? { post: item.id } : { conversation: item.id });
    return !error;
  }

  async function purge(item: TrashItem) {
    const supabase = createClient();
    if (item.kind === "chat") return !(await supabase.rpc("purge_conversation", { conversation: item.id })).error;
    const { data, error } = await supabase.rpc("purge_post", { post: item.id });
    if (data) await supabase.storage.from("post-media").remove([data as string]);
    return !error;
  }

  async function act(targets: TrashItem[], action: (item: TrashItem) => Promise<boolean>) {
    setError("");
    const ids = targets.map((i) => i.id);
    setLeaving(ids); // la carte glisse hors de l'écran pendant l'enregistrement
    const [results] = await Promise.all([Promise.all(targets.map(action)), new Promise((done) => setTimeout(done, 300))]);
    const gone = ids.filter((_, index) => results[index]);
    setItems((all) => all.filter((i) => !gone.includes(i.id)));
    setLeaving([]);
    if (gone.length < ids.length) setError(t("Action impossible."));
  }

  if (!items.length) return <Empty title={t("La corbeille est vide")}>{t("Les publications et discussions supprimées restent ici 30 jours.")}</Empty>;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={cn("min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold", filter === id ? "bg-brand text-on-brand" : "border border-line bg-surface")}>
            {t(label)}
          </button>
        ))}
        <button type="button" className="ml-auto min-h-10 shrink-0 px-2 text-sm font-semibold text-danger" onClick={() => setAsking(items)}>{t("Vider")}</button>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <ul className="space-y-3">
        {shown.map((item) => {
          const Icon = item.kind === "post" ? FileText : MessageSquare;
          return (
            <li key={item.id} className={cn("transition duration-300", leaving.includes(item.id) && "translate-x-full opacity-0")}>
              <Card className="space-y-3 overflow-hidden">
                <div className="flex items-center gap-3">
                  {item.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={item.image} alt="" className="size-14 shrink-0 rounded-2xl object-cover" />
                    : <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand/12 text-brand"><Icon size={24} aria-hidden /></span>}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-fg-soft uppercase">{t(item.kind === "post" ? "Publication" : "Discussion")}</p>
                    <p className="line-clamp-2 font-semibold break-words">{item.title || t("Photo")}</p>
                  </div>
                </div>
                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", item.daysLeft <= 5 ? "bg-danger" : "bg-brand")} style={{ width: `${(item.daysLeft / 30) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-fg-soft">{t("Suppression définitive dans {n} j", { n: item.daysLeft })}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={leaving.length > 0} className={cn(ACTION, "bg-brand text-on-brand")} onClick={() => void act([item], restore)}>
                    <RotateCcw size={16} aria-hidden />{t("Restaurer")}
                  </button>
                  <button type="button" disabled={leaving.length > 0} className={cn(ACTION, "bg-danger/10 text-danger")} onClick={() => setAsking([item])}>
                    <Trash2 size={16} aria-hidden />{t("Supprimer")}
                  </button>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
      {asking && (
        <DeleteSheet
          name={asking.length > 1 ? t("{count} éléments", { count: asking.length }) : asking[0].title || t("Photo")}
          avatarPath={null}
          title={t(asking.length > 1 ? "Vider la corbeille ?" : "Supprimer définitivement ?")}
          detail={t("Cette action est irréversible.")}
          onDelete={() => void act(asking, purge)}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}
