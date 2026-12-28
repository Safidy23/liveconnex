import { redirect } from "next/navigation";

// Pas de page de présentation : le lien du site mène à la connexion.
// Une personne déjà connectée est renvoyée vers /feed par proxy.ts.
export default function Home() {
  redirect("/login");
}
