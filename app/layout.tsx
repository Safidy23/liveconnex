import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { Splash } from "@/components/layout/splash";
import { LocaleProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: { default: "LIVE CONNEX", template: "%s · LIVE CONNEX" },
  description: "Connecter. Communiquer. Partager.",
  // iPhone : ouverture en plein écran depuis l’écran d’accueil.
  appleWebApp: { capable: true, title: "LiveConnex", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  // Android : le clavier redimensionne la page au lieu de masquer la zone de saisie.
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1f1613" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <LocaleProvider locale={locale}>
            <Splash />
            {children}
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
