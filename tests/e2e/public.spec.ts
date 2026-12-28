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

test("l'œil affiche puis masque le mot de passe", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  const input = page.getByLabel("Mot de passe", { exact: true });
  await input.fill("secret-123");
  await expect(input).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await expect(input).toHaveAttribute("type", "text");
  await expect(input).toHaveValue("secret-123");
  await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
  await expect(input).toHaveAttribute("type", "password");
});

test("on peut passer en anglais puis en malgache", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Malagasy" }).click();
  await expect(page.getByRole("heading", { name: "Hiditra" })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "mg");
});
