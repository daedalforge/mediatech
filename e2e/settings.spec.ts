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
      tags: ["classique", "science-fiction"],
    },
  });
  expect(book.status()).toBe(201);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
}

test.describe("réglages par sujet", () => {
  test("renomme un tag et ouvre les membres depuis Réglages", async ({ page, request }) => {
    await prepareSettingsPage(page, request);
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    const settings = page.getByRole("dialog", { name: "Réglages" });
    await expect(settings.getByRole("button", { name: "Tags", exact: true })).toBeVisible();
    await expect(
      settings.getByRole("button", { name: "Membres et invitations", exact: true }),
    ).toBeVisible();

    await settings.getByRole("button", { name: "Tags", exact: true }).click();
    const tags = page.getByRole("dialog", { name: "Tags" });
    await expect(tags).toBeVisible();
    await expect(tags.getByText("classique")).toBeVisible();
    const rename = page.waitForResponse(
      (response) =>
        /\/api\/libraries\/[^/]+\/books\/[^/]+$/.test(response.url()) &&
        response.request().method() === "PATCH" &&
        response.ok(),
    );
    await tags.getByRole("button", { name: "Renommer le tag classique" }).click();
    await tags.getByLabel("Nouveau nom pour le tag classique").fill("fiction");
    await tags.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await rename;
    await expect(tags.getByText("Le tag classique a été renommé en fiction.")).toBeVisible();
    await tags.getByRole("button", { name: "Fermer", exact: true }).click();
    await expect(page.locator(".book-item").filter({ hasText: "Dune" })).toContainText("fiction");

    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Réglages" })
      .getByRole("button", { name: "Membres et invitations", exact: true })
      .click();
    const members = page.getByRole("dialog", { name: "Membres et invitations" });
    await expect(members).toBeVisible();
    await expect(members.getByText("Carnet privé")).toBeVisible();
    await members.getByRole("button", { name: "Gérer les membres de Mon carnet" }).click();
    const share = page.getByRole("dialog", { name: "Partager «\u00A0Mon carnet\u00A0»" });
    await expect(share).toBeVisible();
    await share.getByRole("button", { name: "Fermer", exact: true }).first().click();
  });
});
