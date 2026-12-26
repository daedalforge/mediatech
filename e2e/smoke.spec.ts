import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("le healthcheck répond", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("le front se charge et demande une connexion", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
  await expect(page.getByText("Retrouvez vos bibliothèques et vos livres.")).toBeVisible();
});

test("les données sont inaccessibles sans session", async ({ request }) => {
  const libraries = await request.get("/api/libraries");
  expect(libraries.status()).toBe(401);
  expect(await libraries.json()).toEqual({ error: "Authentification requise." });
});

test("l'écran de connexion est accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
