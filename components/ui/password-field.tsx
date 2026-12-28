"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps } from "react";
import { useT } from "@/lib/i18n/client";

/** Champ mot de passe avec bouton « œil » pour afficher ou masquer la saisie. */
export function PasswordField({ label, error, className, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string; error?: string }) {
  const t = useT();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="space-y-1 text-sm font-medium">
      <label htmlFor={id} className="block">{label}</label>
      <div className="relative">
        <input
          {...props}
          id={id}
          type={visible ? "text" : "password"}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!error}
          className={`${className} pr-12`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t("Masquer le mot de passe") : t("Afficher le mot de passe")}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-fg-soft hover:text-fg"
        >
          <Icon size={20} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      {error && <span className="block text-danger">{error}</span>}
    </div>
  );
}
