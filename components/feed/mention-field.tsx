"use client";

import { Megaphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { fetchFriends } from "@/lib/friends";
import { useT } from "@/lib/i18n/client";
import type { ProfileSummary } from "@/types/database";

type Props = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  userId: string;
  value: string;
  onValue: (value: string) => void;
  /** Une seule ligne : Entrée envoie le formulaire. */
  single?: boolean;
  wrapperClassName?: string;
};

/** Champ de texte qui propose mes contacts dès que l'on tape « @ ». */
export function MentionField({ userId, value, onValue, single, wrapperClassName, ...props }: Props) {
  const t = useT();
  const field = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [friends, setFriends] = useState<ProfileSummary[] | null>(null);
  const token = value.slice(0, caret).match(/(^|\s)@([^\s@]{0,30})$/);
  const wanted = token?.[2].toLowerCase();
  const needed = wanted !== undefined && !friends;

  useEffect(() => {
    if (needed) void fetchFriends(userId).then((list) => setFriends(list ?? []));
  }, [needed, userId]);

  const matches = wanted === undefined ? [] : (friends ?? []).filter((f) => f.username.startsWith(wanted) || f.display_name.toLowerCase().includes(wanted)).slice(0, 5);
  const everyone = wanted !== undefined && ("à la une".startsWith(wanted) || "a la une".startsWith(wanted));

  function insert(mention: string) {
    const before = value.slice(0, caret - wanted!.length - 1);
    const next = `${before}@${mention} ${value.slice(caret)}`;
    const position = before.length + mention.length + 2;
    onValue(next);
    setCaret(position);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(position, position);
    });
  }

  return (
    <div className={cn("min-w-0 flex-1", wrapperClassName)}>
      <textarea
        {...props}
        ref={field}
        value={value}
        rows={single ? 1 : props.rows}
        onChange={(e) => { onValue(e.target.value); setCaret(e.target.selectionStart); }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          if (wanted && (matches.length || everyone)) {
            e.preventDefault();
            insert(matches[0]?.username ?? "à la une");
          } else if (single) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
      />
      {(everyone || matches.length > 0) && (
        <ul aria-label={t("Mentionner")} className="mt-1 rounded-xl border border-line bg-surface p-1 shadow-lg">
          {matches.map((friend) => (
            <li key={friend.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(friend.username)} className={OPTION}>
                <Avatar name={friend.display_name} path={friend.avatar_path} size={32} />
                <span className="min-w-0 truncate font-semibold">{friend.display_name} <span className="font-normal text-fg-soft">@{friend.username}</span></span>
              </button>
            </li>
          ))}
          {everyone && (
            <li>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert("à la une")} className={OPTION}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-on-brand"><Megaphone size={16} aria-hidden /></span>
                <span className="min-w-0 truncate font-semibold">@à la une <span className="font-normal text-fg-soft">{t("Tous mes contacts")}</span></span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

const OPTION = "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-muted";
