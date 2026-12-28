import Link from "next/link";
import { cn } from "@/components/ui";

export function Logo({ href = "/", large = false }: { href?: string; large?: boolean }) {
  const size = large ? "h-14" : "h-9";
  return (
    <Link href={href} aria-label="LiveConnex" className="inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-light.png" alt="" width={720} height={139} className={cn(size, "w-auto dark:hidden")} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-dark.png" alt="" width={720} height={139} className={cn(size, "hidden w-auto dark:block")} />
    </Link>
  );
}
