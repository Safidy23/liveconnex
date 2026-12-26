"use client";

import { useState, useTransition } from "react";
import { relationAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui";

export function RelationButton({
  kind,
  target,
  children,
  variant,
  confirmText,
}: {
  kind: Parameters<typeof relationAction>[0];
  target: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  confirmText?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        variant={variant}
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
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </span>
  );
}
