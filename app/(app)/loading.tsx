import { getT } from "@/lib/i18n/server";
export default async function Loading() {
  const t = await getT();
  return (
    <div role="status" className="space-y-3 p-4">
      <span className="sr-only">{t("Chargement…")}</span>
      {[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted" />)}
    </div>
  );
}
