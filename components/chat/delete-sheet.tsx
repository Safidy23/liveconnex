"use client";

import { Archive, Trash2, UsersRound } from "lucide-react";
import { useCallback } from "react";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";

type Props = {
  name: string;
  avatarPath: string | null;
  group?: boolean;
  onDelete: () => void;
  /** Absent quand la discussion est déjà archivée. */
  onArchive?: () => void;
  onClose: () => void;
  title?: string;
  detail?: string;
};

const BUTTON = "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[.98]";

/** Confirmation de suppression : feuille qui monte du bas sur téléphone, carte centrée sur grand écran. */
export function DeleteSheet({ name, avatarPath, group, onDelete, onArchive, onClose, title, detail }: Props) {
  const t = useT();
  // Ouverte dès son affichage ; Échap et le fond la ferment.
  const show = useCallback((dialog: HTMLDialogElement | null) => {
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={show}
      aria-labelledby="delete-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border border-line bg-surface p-0 text-fg shadow-2xl transition duration-300 ease-out backdrop:bg-black/60 backdrop:backdrop-blur-sm starting:open:translate-y-full starting:open:opacity-0 sm:my-auto sm:rounded-3xl sm:starting:open:translate-y-6"
    >
      <div className="space-y-4 px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-center">
        <span aria-hidden className="mx-auto block h-1.5 w-12 rounded-full bg-line sm:hidden" />
        <span className="relative mx-auto mt-2 block w-fit">
          {group && !avatarPath ? (
            <span className="grid size-20 place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-white"><UsersRound size={36} aria-hidden /></span>
          ) : (
            <Avatar name={name} path={avatarPath} size={80} />
          )}
          <span className="absolute -right-1 -bottom-1 grid size-9 place-items-center rounded-full border-4 border-surface bg-danger text-white transition delay-150 duration-300 starting:scale-0">
            <Trash2 size={15} aria-hidden />
          </span>
        </span>
        <div className="space-y-1">
          <h2 id="delete-title" className="text-xl font-bold">{title ?? t("Supprimer la discussion ?")}</h2>
          <p className="truncate font-semibold text-brand">{name}</p>
          <p className="text-sm text-fg-soft">{detail ?? t("L’historique disparaît pour vous seulement. Les autres personnes gardent leurs messages. Récupérable 30 jours dans la corbeille.")}</p>
        </div>
        <div className="space-y-2">
          <button type="button" className={`${BUTTON} bg-danger text-white shadow-lg`} onClick={(e) => { e.currentTarget.closest("dialog")!.close(); onDelete(); }}>
            <Trash2 size={18} aria-hidden />{t("Supprimer")}
          </button>
          {onArchive && (
            <button type="button" className={`${BUTTON} bg-brand/12 text-brand`} onClick={(e) => { e.currentTarget.closest("dialog")!.close(); onArchive(); }}>
              <Archive size={18} aria-hidden />{t("Archiver plutôt")}
            </button>
          )}
          <form method="dialog">
            <button className={`${BUTTON} text-fg-soft hover:bg-muted`} autoFocus>{t("Annuler")}</button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
