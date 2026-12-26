import { expect, test } from "@playwright/test";

test("accueil, inscription et absence de défilement horizontal", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Connecter. Communiquer. Partager." })).toBeVisible();
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await expect(page.getByRole("heading", { name: "Créer un compte" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("les pages privées redirigent vers la connexion", async ({ page }) => {
  for (const path of ["/feed", "/messages", "/contacts", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});
