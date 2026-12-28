import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDate, translate } from "@/lib/i18n";
import { dictionary } from "@/lib/i18n/dictionary";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );

describe("traductions", () => {
  it("chaque texte passé à t() existe dans le dictionnaire", () => {
    const missing = ["app", "components"].flatMap(files).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/(?<![\w.])t\("((?:[^"\\]|\\.)*)"/g)]
        .map((m) => m[1])
        .filter((key) => !Object.hasOwn(dictionary, key)),
    );
    expect(missing).toEqual([]);
  });

  it("garde les mêmes variables dans chaque langue", () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    const wrong = Object.entries(dictionary).filter(([fr, values]) => values.some((v) => !v || vars(v) !== vars(fr)));
    expect(wrong.map(([fr]) => fr)).toEqual([]);
  });

  it("traduit, y compris les messages déjà formatés", () => {
    expect(translate("en", "Accueil")).toBe("Home");
    expect(translate("mg", "Écrire à {name}", { name: "Soa" })).toBe("Hanoratra an'i Soa");
    expect(translate("en", "Taille maximale : 2 Mo.")).toBe("Maximum size: 2 MB.");
    expect(translate("fr", "Accueil")).toBe("Accueil");
    expect(translate("en", "texte inconnu")).toBe("texte inconnu");
  });

  it("écrit les dates en malgache", () => {
    expect(formatDate("mg", "2026-12-28T09:00:00Z", "full")).toBe("Alatsinainy 28 Desambra");
  });
});
