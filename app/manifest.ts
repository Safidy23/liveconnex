import type { MetadataRoute } from "next";

/** Permet « Ajouter à l'écran d'accueil » sur Android. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LIVE CONNEX",
    short_name: "LiveConnex",
    description: "Connecter. Communiquer. Partager.",
    id: "/feed",
    start_url: "/feed",
    scope: "/",
    display: "standalone",
    background_color: "#fff9f6",
    theme_color: "#cf3a0e",
    lang: "fr",
    icons: [
      { src: "/app-v2-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-v2-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-v2-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
