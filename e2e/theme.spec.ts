import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { attachSession, createAccount } from "./helpers.js";

async function prepareThemePage(page: Page, request: APIRequestContext): Promise<void> {
  const account = await createAccount(request, "Compte thème");
  await attachSession(page, account);
  const librariesResponse = await request.get("/api/libraries");
  expect(librariesResponse.ok()).toBe(true);
  const libraries = (await librariesResponse.json()) as Array<{ id: string }>;
  const libraryId = libraries[0]?.id;
  if (!libraryId) throw new Error("Bibliothèque de test absente.");
  const book = await request.post(`/api/libraries/${libraryId}/books`, {
    data: { title: "Dune", author: "Frank Herbert", status: "read" },
  });
  expect(book.status()).toBe(201);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
}

test.describe("thème et navigation desktop", () => {
  test("choisit un thème dans Réglages, met à jour l'illustration et le retrouve après rechargement", async ({
    page,
    request,
  }) => {
    await prepareThemePage(page, request);
    const art = page.locator(".masthead .theme-header-art");
    await expect(art).toHaveAttribute("src", "/theme-art/carnet.svg");
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    const settings = page.getByRole("dialog", { name: "Réglages" });
    await expect(settings).toBeVisible();
    const save = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/preferences/theme") &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await settings.getByRole("button", { name: "Clair Base claire", exact: true }).click();
    await save;
    await settings.getByRole("button", { name: "Fermer", exact: true }).click();
    await expect(settings).toBeHidden();
    await expect(art).toHaveAttribute("src", "/theme-art/clair.svg");

    await page.evaluate("localStorage.clear()");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.locator(".masthead .theme-header-art")).toHaveAttribute(
      "src",
      "/theme-art/clair.svg",
    );
  });
});

test.describe("thème et navigation mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("garde la barre basse dans les trois espaces et applique le thème choisi", async ({
    page,
    request,
  }) => {
    await prepareThemePage(page, request);
    const art = page.locator(".mobile-theme-band .theme-header-art");
    await expect(art).toHaveAttribute("src", "/theme-art/carnet.svg");
    await expect(page.locator(".mobile-appbar__summary")).toContainText(
      "1 livre · 1 bibliothèque",
    );
    await expect(page.locator(".mobile-fab")).toHaveCount(0);
    const navigation = page.getByRole("navigation", { name: "Navigation principale" });
    await expect(navigation.getByRole("button", { name: "Carnet", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.getByRole("button", { name: /^Réglages/ }).click();
    let settings = page.getByRole("dialog", { name: "Réglages" });
    await expect(settings).toBeVisible();
    const settingsNav = settings.getByRole("navigation", { name: "Navigation principale" });
    await expect(
      settingsNav.getByRole("button", { name: /^Réglages/ }),
    ).toHaveAttribute("aria-current", "page");
    const save = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/preferences/theme") &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await settings.getByRole("button", { name: "Sombre Base sombre", exact: true }).click();
    await save;
    await settingsNav.getByRole("button", { name: "Carnet", exact: true }).click();
    await expect(settings).toBeHidden();
    await expect(art).toHaveAttribute("src", "/theme-art/sombre.svg");

    await page.getByRole("button", { name: "Ouvrir le bibliothécaire" }).click();
    const assistant = page.getByRole("dialog", { name: "Le bibliothécaire" });
    await expect(assistant).toBeVisible();
    const assistantNav = assistant.getByRole("navigation", { name: "Navigation principale" });
    await expect(
      assistantNav.getByRole("button", { name: "Ouvrir le bibliothécaire" }),
    ).toHaveAttribute("aria-current", "page");
    await assistantNav.getByRole("button", { name: /^Réglages/ }).click();
    settings = page.getByRole("dialog", { name: "Réglages" });
    await expect(settings).toBeVisible();
    await settings.getByRole("button", { name: "Fermer", exact: true }).click();
    await expect(settings).toBeHidden();

    await page.evaluate("localStorage.clear()");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.locator(".mobile-theme-band .theme-header-art")).toHaveAttribute(
      "src",
      "/theme-art/sombre.svg",
    );
    const overflow = await page.evaluate(
      "document.documentElement.scrollWidth - document.documentElement.clientWidth",
    );
    expect(overflow).toBe(0);
  });
});
