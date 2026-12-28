"use client";

import { useState, useTransition } from "react";
import { relationAction } from "@/app/(app)/actions";
import { Button, cn } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

export function RelationButton({
  kind,
  target,
  children,
  variant,
  confirmText,
  block,
  className,
}: {
  kind: Parameters<typeof relationAction>[0];
  target: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  confirmText?: string;
  /** Occupe toute la largeur disponible. */
  block?: boolean;
  className?: string;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className={block ? "flex w-full flex-col gap-1" : "inline-flex items-center gap-2"}>
      <Button
        variant={variant}
        className={cn(block && "w-full px-2", className)}
        disabled={pending}
        onClick={() => {
          if (confirmText && !window.confirm(confirmText)) return;
          setError("");
          start(async () => {
            const result = await relationAction(kind, target);
            if (result) setError(result.error);
          });
        }}
      >
        {children}
      </Button>
      {error && <span role="alert" className="text-sm text-danger">{t(error)}</span>}
    </span>
  );
}
