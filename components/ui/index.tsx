import type { ComponentProps } from "react";
import { PasswordField } from "./password-field";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const variants = {
  primary: "bg-brand text-on-brand hover:bg-brand-strong",
  secondary: "border border-line bg-surface text-fg hover:bg-muted",
  danger: "border border-danger text-danger hover:bg-muted",
  ghost: "text-fg-soft hover:bg-muted hover:text-fg",
};

export function buttonClass(variant: keyof typeof variants = "primary", extra?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    extra,
  );
}

export function Button({ variant, className, ...props }: ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  return <button type="button" className={buttonClass(variant, className)} {...props} />;
}

export const inputClass = "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base text-fg placeholder:text-fg-soft";

export function Field({ label, error, ...props }: ComponentProps<"input"> & { label: string; error?: string }) {
  if (props.type === "password") return <PasswordField {...props} label={label} error={error} className={inputClass} />;
  return (
    <label className="block space-y-1 text-sm font-medium">
      <span>{label}</span>
      <input className={inputClass} aria-invalid={!!error} {...props} />
      {error && <span className="block text-danger">{error}</span>}
    </label>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border border-line bg-surface p-4 shadow-sm", className)} {...props} />;
}

export function Notice({ kind = "info", children }: { kind?: "info" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={cn("rounded-xl border bg-muted px-3 py-2 text-sm", kind === "error" ? "border-danger text-danger" : "border-line")}
    >
      {children}
    </p>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-fg-soft">{children}</div>}
    </div>
  );
}
