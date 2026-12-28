import { expect, test } from "@playwright/test";

test("le lien du site mène à la connexion, puis à l'inscription", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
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
