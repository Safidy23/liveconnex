import Link from "next/link";
import { MessageCircle, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { buttonClass, Card } from "@/components/ui";

const features = [
  { icon: MessageCircle, title: "Messagerie en direct", text: "Conversations privées, fichiers et accusés de lecture." },
  { icon: Users, title: "Vos contacts", text: "Recherchez des personnes, invitez-les, gérez vos relations." },
  { icon: ShieldCheck, title: "Sous votre contrôle", text: "Présence, lecture, blocage et signalement réglables." },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4">
      <header className="flex items-center justify-between py-4">
        <Logo />
        <Link href="/login" className={buttonClass("ghost")}>Se connecter</Link>
      </header>
      <main>
        <section className="my-6 rounded-3xl bg-gradient-to-br from-[#b92f08] to-[#e8620c] px-6 py-16 text-center text-white">
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Connecter. Communiquer. Partager.</h1>
          <p className="mx-auto mt-4 max-w-xl text-lg">Retrouvez vos proches et discutez en temps réel, sur ordinateur comme sur téléphone.</p>
          <Link href="/signup" className="mt-8 inline-flex min-h-11 items-center rounded-xl bg-white px-6 font-bold text-[#a92d08]">
            Créer un compte
          </Link>
        </section>
        <section className="grid gap-4 pb-8 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <Card key={title}>
              <Icon className="text-brand" aria-hidden />
              <h2 className="mt-2 font-bold">{title}</h2>
              <p className="text-sm text-fg-soft">{text}</p>
            </Card>
          ))}
        </section>
      </main>
      <footer className="flex gap-4 border-t border-line py-4 text-sm text-fg-soft">
        <Link href="/privacy">Confidentialité</Link>
        <Link href="/terms">Conditions d’utilisation</Link>
      </footer>
    </div>
  );
}
