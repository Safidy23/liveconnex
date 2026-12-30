/** Bandeau d'en-tête des pages Favoris et Corbeille. */
export function Hero({ icon, title, detail, gradient }: { icon: React.ReactNode; title: string; detail: string; gradient: string }) {
  return (
    <header className={`relative overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lg ${gradient}`}>
      <span aria-hidden className="absolute -top-10 -right-8 size-36 rounded-full bg-white/10" />
      <span aria-hidden className="absolute right-14 -bottom-12 size-28 rounded-full bg-white/10" />
      <div className="relative flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20 backdrop-blur">{icon}</span>
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-white/90">{detail}</p>
        </div>
      </div>
    </header>
  );
}
