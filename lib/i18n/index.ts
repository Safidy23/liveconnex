import { dictionary } from "./dictionary";

export const LOCALES = ["fr", "en", "mg"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "lang";
export const toLocale = (value: unknown): Locale => (LOCALES.includes(value as Locale) ? (value as Locale) : "fr");

export type Translate = (text: string, params?: Record<string, string | number>) => string;

const fill = (text: string, params?: Record<string, string | number>) =>
  params ? text.replace(/\{(\w+)\}/g, (all, key) => String(params[key] ?? all)) : text;

// Messages déjà formatés (ex. « Taille maximale : 2 Mo. ») reconnus d'après leur modèle.
const patterns = Object.keys(dictionary)
  .filter((key) => /\{\w+\}/.test(key))
  .map((key) => {
    const names: string[] = [];
    const source = key
      .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
      .replace(/\{(\w+)\}/g, (_, name) => {
        names.push(name);
        return "(.+?)";
      });
    return { key, names, regex: new RegExp(`^${source}$`) };
  });

/** Texte sans traduction connue : on garde le français. */
export function translate(locale: Locale, text: string, params?: Record<string, string | number>): string {
  if (locale === "fr") return fill(text, params);
  const index = locale === "en" ? 0 : 1;
  if (Object.hasOwn(dictionary, text)) return fill(dictionary[text][index], params);
  if (!params) {
    for (const { key, names, regex } of patterns) {
      const match = regex.exec(text);
      if (match) return fill(dictionary[key][index], Object.fromEntries(names.map((n, i) => [n, match[i + 1]])));
    }
  }
  return fill(text, params);
}

const MG_DAYS = ["Alahady", "Alatsinainy", "Talata", "Alarobia", "Alakamisy", "Zoma", "Sabotsy"];
const MG_MONTHS = ["Janoary", "Febroary", "Martsa", "Aprily", "Mey", "Jona", "Jolay", "Aogositra", "Septambra", "Oktobra", "Novambra", "Desambra"];
const TIME_ZONE = "Indian/Antananarivo";

/** Dates en toutes lettres (le malgache n'est pas pris en charge par tous les navigateurs). */
export function formatDate(locale: Locale, value: string | Date, style: "full" | "month" | "short"): string {
  const date = new Date(value);
  if (locale !== "mg") {
    const options: Intl.DateTimeFormatOptions =
      style === "full" ? { weekday: "long", day: "numeric", month: "long" }
      : style === "month" ? { month: "long", year: "numeric" }
      : { day: "numeric", month: "short" };
    return date.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { ...options, timeZone: TIME_ZONE });
  }
  // « en-CA » donne AAAA-MM-JJ dans le bon fuseau.
  const [year, month, day] = date.toLocaleDateString("en-CA", { timeZone: TIME_ZONE }).split("-").map(Number);
  const weekday = MG_DAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const name = MG_MONTHS[month - 1];
  return style === "full" ? `${weekday} ${day} ${name}` : style === "month" ? `${name} ${year}` : `${day} ${name}`;
}
