import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { attachSession, createAccount } from "./helpers.js";

async function prepareSettingsPage(page: Page, request: APIRequestContext): Promise<void> {
  const account = await createAccount(request, "Compte réglages");
  await attachSession(page, account);
  const librariesResponse = await request.get("/api/libraries");
  expect(librariesResponse.ok()).toBe(true);
  const libraries = (await librariesResponse.json()) as Array<{ id: string }>;
  const libraryId = libraries[0]?.id;
  if (!libraryId) throw new Error("Bibliothèque de test absente.");
  const book = await request.post(`/api/libraries/${libraryId}/books`, {
    data: {
      title: "Dune",
      author: "Frank Herbert",
      status: "read",
      rating: 5,
      tags: ["classique", "science-fiction"],
    },
  });
  expect(book.status()).toBe(201);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
}

test.describe("réglages unifiés en page", () => {
  test("affiche la fiche bibliothèque avec stats, renomme un tag et ouvre le partage sans modales empilées", async ({
    page,
    request,
  }) => {
    await prepareSettingsPage(page, request);
    await page.getByRole("button", { name: /^Réglages/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Onglet Bibliothèques → Fiche bibliothèque cliquable avec statistiques
    await page.getByRole("button", { name: /Ouvrir la fiche de Mon carnet/ }).click();
    await expect(page.getByRole("heading", { name: "Mon carnet" })).toBeVisible();
    await expect(page.getByText(/Lus \(100 %\)/)).toBeVisible();
    await expect(page.getByText("5.0")).toBeVisible();

    // Onglet Tags → renommage inline
    await page.getByRole("tab", { name: "Tags" }).click();
    await expect(page.getByText("#classique")).toBeVisible();
    const rename = page.waitForResponse(
      (response) =>
        /\/api\/libraries\/[^/]+\/books\/[^/]+$/.test(response.url()) &&
        response.request().method() === "PATCH" &&
        response.ok(),
    );
    await page.getByRole("button", { name: "Renommer le tag classique" }).click();
    await page.getByLabel("Nouveau nom pour le tag classique").fill("fiction");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await rename;
    await expect(page.getByRole("button", { name: /Voir les livres avec le tag #?fiction/ })).toBeVisible();

    // Onglet Partage → accès direct à la fiche bibliothèque
    await page.getByRole("tab", { name: /^Partage/ }).click();
    const sharingPanel = page.getByRole("tabpanel");
    await expect(sharingPanel.getByText("Compte réglages")).toBeVisible();
    await sharingPanel.getByRole("button", { name: /Ouvrir la fiche/ }).click();
    await expect(page.getByRole("heading", { name: "Mon carnet" })).toBeVisible();

    // Retour au Carnet : le tag renommé est bien visible sur la carte
    await page.getByRole("button", { name: "Carnet", exact: true }).click();
    await expect(page.locator(".book-item").filter({ hasText: "Dune" })).toContainText("fiction");
  });
});
