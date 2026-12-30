/** Marche à suivre pour installer l'application quand le navigateur n'ouvre pas de fenêtre lui-même. */
export type InstallGuide = {
  steps: string[];
  /** Navigateur intégré à une autre application (Facebook…) : il faut en sortir pour installer. */
  inApp?: "android" | "ios";
};

const ADD = "Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».";
const CONFIRM = "Confirmez l’installation.";

export function installGuide(userAgent: string, touchPoints = 0): InstallGuide {
  // Un iPad récent se présente comme un Mac : l'écran tactile le trahit.
  const ios = /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
  const android = /Android/.test(userAgent);

  if (/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|MicroMessenger|BytedanceWebview|musical_ly|; wv\)/.test(userAgent))
    return ios
      ? { inApp: "ios", steps: ["Copiez le lien ci-dessous.", "Ouvrez Safari et collez le lien.", "Touchez de nouveau « Installer l’application »."] }
      : { inApp: "android", steps: ["Ouvrez le site dans Chrome avec le bouton ci-dessous.", "Touchez de nouveau « Installer l’application »."] };

  if (ios) return { steps: ["Touchez le bouton Partager du navigateur.", "Choisissez « Sur l’écran d’accueil ».", "Touchez « Ajouter »."] };
  if (android && /SamsungBrowser/.test(userAgent)) return { steps: ["Ouvrez le menu ☰ en bas de l’écran.", "Choisissez « Ajouter la page à », puis « Écran d’accueil ».", CONFIRM] };
  if (android) return { steps: ["Ouvrez le menu ⋮ du navigateur.", ADD, CONFIRM] };
  if (/Firefox/.test(userAgent)) return { steps: ["Firefox sur ordinateur n’installe pas les sites.", "Ouvrez ce site dans Chrome ou Edge.", "Touchez de nouveau « Installer l’application »."] };
  if (/Macintosh/.test(userAgent) && /Safari/.test(userAgent) && !/Chrome|Chromium|Edg/.test(userAgent))
    return { steps: ["Ouvrez le menu Fichier de Safari.", "Choisissez « Ajouter au Dock ».", "Confirmez l’installation."] };
  return { steps: ["Cliquez sur l’icône d’installation à droite de la barre d’adresse, ou ouvrez le menu du navigateur.", "Choisissez « Installer LIVE CONNEX ».", CONFIRM] };
}

/** Lien qui ouvre la même page dans Chrome sur Android. */
export const chromeIntent = (url: string) => {
  const { host, pathname, search } = new URL(url);
  return `intent://${host}${pathname}${search}#Intent;scheme=https;package=com.android.chrome;end`;
};
