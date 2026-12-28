import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { attachSession, createAccount } from "./helpers.js";

/** iOS Safari zoome le viewport quand un contrôle de formulaire sous 16 px reçoit le focus. */
async function expectTouchControlsAtLeast16(page: Page, rootSelector = "body"): Promise<void> {
  const sizes = (await page.evaluate(`(() => {
    const root = document.querySelector(${JSON.stringify(rootSelector)});
    if (!root) return [];
    return Array.from(
      root.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), select, textarea'),
    ).map((element) => parseFloat(getComputedStyle(element).fontSize));
  })()`)) as number[];
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16);
}

const MOBILE_BOOKS = [
  { title: "Dune", author: "Frank Herbert", status: "read", rating: 5, tags: ["classique", "science-fiction"] },
  { title: "La Peste", author: "Albert Camus", status: "to-read", tags: ["classique"] },
  { title: "Le Hobbit", author: "J.R.R. Tolkien", status: "read", rating: 4, tags: ["fantasy"] },
  { title: "Sapiens", author: "Yuval Noah Harari", status: "reading", tags: ["essai"] },
  { title: "Les Fourmis", author: "Bernard Werber", status: "to-read", tags: ["science-fiction"] },
  { title: "Akira, tome 1", author: "Katsuhiro Otomo", status: "read", rating: 4, tags: ["manga"] },
  { title: "Le Petit Prince", author: "Antoine de Saint-Exupéry", status: "read", rating: 5, tags: ["classique"] },
  { title: "Les Fleurs du mal", author: "Charles Baudelaire", status: "to-read", tags: ["poésie"] },
] as const;

async function firstLibraryId(request: APIRequestContext): Promise<string> {
  const response = await request.get("/api/libraries");
  expect(response.ok()).toBe(true);
  const libraries = (await response.json()) as Array<{ id: string }>;
  const first = libraries[0];
  if (!first) throw new Error("Aucune bibliothèque de test.");
  return first.id;
}

async function seedBooks(request: APIRequestContext, libraryId: string): Promise<void> {
  for (const book of MOBILE_BOOKS) {
    const response = await request.post(`/api/libraries/${libraryId}/books`, { data: book });
    expect(response.status()).toBe(201);
  }
}

async function prepareMobilePage(page: Page, request: APIRequestContext) {
  const account = await createAccount(request, "Alex mobile");
  await attachSession(page, account);
  const libraryId = await firstLibraryId(request);
  await seedBooks(request, libraryId);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
  await expect(page.locator(".books")).toBeVisible();
  return { account, libraryId };
}

test.describe("carnet mobile — cartes par défaut", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("les cartes sont dans le premier écran et la feuille filtre tous les critères", async ({ page, request }) => {
    await prepareMobilePage(page, request);
    await page.emulateMedia({ reducedMotion: "reduce" });

    const geometry = (await page.evaluate(`(() => {
      const list = document.querySelector(".books")?.getBoundingClientRect();
      const first = document.querySelector(".book-item")?.getBoundingClientRect();
      const card = document.querySelector(".book-item");
      const cover = document.querySelector(".book-item > .cover");
      const status = document.querySelector(".book-item .status-select__control");
      return {
        listTop: list?.top ?? -1,
        bandHeight: document.querySelector(".mobile-theme-band")?.getBoundingClientRect().height ?? -1,
        bandWidth: document.querySelector(".mobile-theme-band")?.getBoundingClientRect().width ?? -1,
        firstBottom: first?.bottom ?? -1,
        viewportHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        siteHeader: document.querySelector(".site-header") !== null,
        masthead: document.querySelector(".masthead") !== null,
        filterRail: document.querySelector(".filter-rail") !== null,
        listControls: document.querySelector(".list-controls") !== null,
        resultsBar: document.querySelector(".results-bar") !== null,
        toolbar: document.querySelector(".toolbar") !== null,
        grid: document.querySelector(".books") !== null,
        mobileList: document.querySelector(".mobile-book-list") !== null,
        columns: document.querySelector(".books")
          ? getComputedStyle(document.querySelector(".books")).gridTemplateColumns.split(" ").length
          : 0,
        coverHeight: cover?.getBoundingClientRect().height ?? -1,
        cardContentHeight: card
          ? card.getBoundingClientRect().height -
            parseFloat(getComputedStyle(card).paddingTop) -
            parseFloat(getComputedStyle(card).paddingBottom) -
            parseFloat(getComputedStyle(card).borderTopWidth) -
            parseFloat(getComputedStyle(card).borderBottomWidth)
          : -1,
        statusHeight: status?.getBoundingClientRect().height ?? -1,
      };
    })()`)) as {
      listTop: number;
      bandHeight: number;
      bandWidth: number;
      firstBottom: number;
      viewportHeight: number;
      scrollWidth: number;
      viewportWidth: number;
      siteHeader: boolean;
      masthead: boolean;
      filterRail: boolean;
      listControls: boolean;
      resultsBar: boolean;
      toolbar: boolean;
      grid: boolean;
      mobileList: boolean;
      columns: number;
      coverHeight: number;
      cardContentHeight: number;
      statusHeight: number;
    };
    const illustrationHeight = (geometry.bandWidth * 104) / 168;
    expect(Math.abs(geometry.bandHeight - illustrationHeight)).toBeLessThan(2);
    expect(geometry.listTop).toBeLessThanOrEqual(geometry.bandHeight + 20);
    expect(geometry.firstBottom).toBeLessThan(geometry.viewportHeight);
    expect(geometry.firstBottom).toBeGreaterThan(0);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.siteHeader).toBe(false);
    expect(geometry.masthead).toBe(false);
    expect(geometry.filterRail).toBe(false);
    expect(geometry.listControls).toBe(false);
    expect(geometry.resultsBar).toBe(false);
    expect(geometry.toolbar).toBe(false);
    expect(geometry.grid).toBe(true);
    expect(geometry.mobileList).toBe(false);
    expect(geometry.columns).toBe(1);
    expect(Math.abs(geometry.coverHeight - geometry.cardContentHeight)).toBeLessThan(1.5);
    expect(geometry.statusHeight).toBeGreaterThanOrEqual(24);
    expect(geometry.statusHeight).toBeLessThanOrEqual(32);
    await expectTouchControlsAtLeast16(page);

    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(accessibility.violations).toEqual([]);

    await page.evaluate("window.scrollTo(0, 500)");
    await expect.poll(async () => JSON.parse(await page.evaluate(
      `JSON.stringify({
        bar: Math.round(document.querySelector(".mobile-appbar")?.getBoundingClientRect().top ?? 0),
        band: Math.round(document.querySelector(".mobile-theme-band")?.getBoundingClientRect().top ?? 0),
      })`,
    ))).toEqual({ bar: 0, band: -500 });
    await expect(page.locator(".mobile-appbar")).toHaveClass(/is-scrolled/);
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();

    await page.getByRole("button", { name: /Rechercher et filtrer/ }).click();
    const dialog = page.getByRole("dialog", { name: "Rechercher et filtrer" });
    await expectTouchControlsAtLeast16(page, "dialog[open]");
    const controlsAccessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(controlsAccessibility.violations).toEqual([]);
    await dialog.getByRole("searchbox").fill("Dune");
    await expect(dialog.getByRole("button", { name: "Voir 1 livre" })).toBeVisible();
    await dialog.getByRole("radio", { name: /Lus/ }).check();
    await dialog.getByRole("checkbox", { name: /#classique/ }).check();
    await dialog.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.locator(".mobile-summary .results-count")).toHaveText("1 résultat");
    await expect(page.locator(".mobile-summary")).toContainText("« Dune »");
    await expect(page.locator(".books")).toBeVisible();
    await expect(page.locator(".book-title")).toHaveText(["Dune"]);
  });

  test("les feuilles Bibliothèques et Réglages restent accessibles", async ({ page, request }) => {
    const account = await createAccount(request, "Alex mobile");
    await attachSession(page, account);
    const libraryId = await firstLibraryId(request);
    const extraLibraryResponse = await request.post("/api/libraries", { data: { name: "Le salon" } });
    expect(extraLibraryResponse.status()).toBe(201);
    const extraLibrary = (await extraLibraryResponse.json()) as { id: string };
    await request.post(`/api/libraries/${extraLibrary.id}/books`, {
      data: { title: "Le Hobbit", author: "J.R.R. Tolkien", status: "to-read" },
    });
    await request.post(`/api/libraries/${libraryId}/books`, {
      data: { title: "Dune", author: "Frank Herbert", status: "read", rating: 5, tags: ["classique"] },
    });
    await page.goto("/");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Le Hobbit" })).toBeVisible();

    await page.getByRole("button", { name: /Réglages/ }).click();
    let settings = page.getByRole("dialog", { name: "Réglages" });
    await expect(settings).toBeVisible();
    const settingsAccessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(settingsAccessibility.violations).toEqual([]);
    await expect(settings).toContainText("Alex mobile");
    await settings.getByRole("button", { name: "Gérer les bibliothèques" }).click();
    const libraries = page.getByRole("dialog", { name: "Bibliothèques" });
    await expect(libraries).toBeVisible();
    const librariesAccessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(librariesAccessibility.violations).toEqual([]);
    await expect(libraries.getByText("Le salon", { exact: true })).toBeVisible();
    await expect(page.locator(".books")).toBeVisible();
    await libraries.getByRole("button", { name: "Fermer" }).click();

    await page.getByRole("button", { name: /Réglages/ }).click();
    settings = page.getByRole("dialog", { name: "Réglages" });
    await expect(settings).toBeVisible();
    await settings.getByRole("button", { name: "Installer l’application" }).click();
    const install = page.getByRole("dialog", { name: "Installer Mediatech" });
    await expect(install).toBeVisible();
    const installAccessibility = await new AxeBuilder({ page }).include("dialog.dialog--small").analyze();
    expect(installAccessibility.violations).toEqual([]);
    await install.getByText("Fermer").click();
    await expect(install).toBeHidden();
    await expect(settings).toBeVisible();
    await settings.getByRole("button", { name: "Gérer les emplacements" }).click();
    await expect(page.getByRole("dialog", { name: "Gérer les emplacements" })).toBeVisible();
    await page.getByRole("dialog", { name: "Gérer les emplacements" }).getByRole("button", { name: "Fermer" }).first().click();

    await page.getByRole("button", { name: "Ajouter un livre" }).click();
    const add = page.getByRole("dialog", { name: "Ajouter un livre" });
    await expect(add).toBeVisible();
    const cameraUpload = add.getByLabel("Prendre une photo");
    await expect(cameraUpload).toBeVisible();
    await expect(cameraUpload).toHaveAttribute("capture", "environment");
    const addAccessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(addAccessibility.violations).toEqual([]);
    await add.getByRole("button", { name: "Annuler" }).click();
  });

  test("les tags trop nombreux restent dans la carte sans décaler le bouton Ajouter", async ({
    page,
    request,
  }) => {
    const account = await createAccount(request, "Alex mobile");
    await attachSession(page, account);
    const libraryId = await firstLibraryId(request);
    const created = await request.post(`/api/libraries/${libraryId}/books`, {
      data: {
        title: "Naruto 01",
        author: "Masashi Kishimoto",
        tags: [
          "manga",
          "naruto",
          "un-tag-particulièrement-long-qui-ne-doit-pas-déborder",
          "action",
          "aventure",
          "shōnen",
        ],
      },
    });
    expect(created.status()).toBe(201);

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await expect(page.locator(".book-item")).toHaveCount(1);
    await expect(page.locator(".book-item .tag")).toHaveCount(4);
    await expect(page.locator(".book-item .tag--more")).toHaveText("+3");
    await expect(page.locator(".book-item")).not.toContainText("action");

    const geometry = (await page.evaluate(`(() => {
      const card = document.querySelector(".book-item");
      const tags = Array.from(document.querySelectorAll(".book-item .tag"));
      const cardRect = card?.getBoundingClientRect();
      const fab = document.querySelector(".mobile-fab")?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        tagOverflow: cardRect
          ? tags.some((tag) => {
              const rect = tag.getBoundingClientRect();
              return rect.right > cardRect.right + 0.5 || rect.left < cardRect.left - 0.5;
            })
          : true,
        fabRight: fab?.right ?? -1,
        fabBottom: fab?.bottom ?? -1,
      };
    })()`)) as {
      scrollWidth: number;
      viewportWidth: number;
      viewportHeight: number;
      tagOverflow: boolean;
      fabRight: number;
      fabBottom: number;
    };
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.tagOverflow).toBe(false);
    expect(geometry.fabRight).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.fabBottom).toBeLessThanOrEqual(geometry.viewportHeight);
  });
});
