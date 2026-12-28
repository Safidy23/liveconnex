"use client";

import Link from "next/link";
import { cn } from "@/components/ui";
import type { NavItem } from "./nav";
import { useT } from "@/lib/i18n/client";

export function NavEntry({
  item, active, wide, onShare, onNavigate,
}: {
  item: NavItem;
  active: boolean;
  wide?: boolean;
  onShare: () => void;
  onNavigate?: () => void;
}) {
  const t = useT();
  const Icon = item.icon;
  const soon = !item.href && !item.action;
  const title = soon ? t("{label} (bientôt)", { label: t(item.label) }) : t(item.label);
  const className = cn(
    "group relative flex shrink-0 items-center rounded-xl transition",
    wide ? "min-h-12 w-full gap-4 px-4 text-[15px] font-medium" : "size-11 justify-center",
    active ? "bg-brand/12 text-brand" : "text-fg-soft hover:bg-muted hover:text-fg",
    soon && "cursor-default opacity-40 hover:bg-transparent hover:text-fg-soft",
  );
  const content = (
    <>
      <Icon size={21} strokeWidth={1.75} aria-hidden />
      {wide ? <span>{t(item.label)}</span> : <span className="sr-only">{title}</span>}
      {wide && soon && <span className="ml-auto rounded-full border border-line px-2 text-xs">{t("bientôt")}</span>}
    </>
  );

  if (item.href)
    return (
      <Link href={item.href} title={title} aria-current={active ? "page" : undefined} className={className} onClick={onNavigate}>
        {content}
      </Link>
    );
  return (
    <button type="button" title={title} aria-disabled={soon} className={className} onClick={soon ? undefined : onShare}>
      {content}
    </button>
  );
}
