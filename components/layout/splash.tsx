"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

/** Écran de démarrage : affiché au premier chargement, puis s'efface. */
export function Splash() {
  const t = useT();
  const [step, setStep] = useState<"show" | "leave" | "gone">("show");

  useEffect(() => {
    const leave = setTimeout(() => setStep("leave"), 900);
    const gone = setTimeout(() => setStep("gone"), 1400);
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, []);

  if (step === "gone") return null;
  return (
    <div aria-hidden data-leaving={step === "leave" || undefined} className="splash">
      <div className="splash-mark">
        <span className="splash-ring" />
        <span className="splash-ring [animation-delay:.5s]" />
        <span className="splash-ring [animation-delay:1s]" />
        {/* Icône du site dans le navigateur, icône de l'application une fois installée (voir globals.css). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={96} height={96} className="splash-web" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app-v2-192.png" alt="" width={96} height={96} className="splash-app" />
      </div>
      <div className="splash-bar"><span /></div>
      <p className="splash-tagline">{t("Connecter. Communiquer. Partager.")}</p>
    </div>
  );
}
