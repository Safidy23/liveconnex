"use client";

import { publicEnv } from "@/lib/env";
import { cn } from ".";
import { useT } from "@/lib/i18n/client";

export function Avatar({ name, path, size = 40, online }: { name: string; path?: string | null; size?: number; online?: boolean }) {
  const t = useT();
  const url = path ? `${publicEnv.url}/storage/v1/object/public/avatars/${path}` : null;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full rounded-full object-cover" />
      ) : (
        <span aria-hidden className={cn("grid size-full place-items-center rounded-full bg-gradient-to-br from-brand to-accent font-bold text-white")}>
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      {online && <span title={t("En ligne")} className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-surface bg-green-500" />}
    </span>
  );
}
