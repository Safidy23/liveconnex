"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/components/ui";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";

const options: [Locale, string, string][] = [["fr", "FR", "Français"], ["en", "EN", "English"], ["mg", "MG", "Malagasy"]];

function remember(value: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useT();

  function choose(value: Locale) {
    remember(value);
    router.refresh();
  }

  return (
    <div role="group" aria-label={t("Langue")} className={cn("inline-flex rounded-full border border-line bg-surface p-1", className)}>
      {options.map(([value, short, name]) => (
        <button key={value} type="button" lang={value} title={name} aria-label={name} aria-pressed={locale === value} onClick={() => choose(value)}
          className={cn("min-h-9 min-w-11 rounded-full px-3 text-sm font-bold", locale === value ? "bg-brand text-on-brand" : "text-fg-soft")}>
          {short}
        </button>
      ))}
    </div>
  );
}
