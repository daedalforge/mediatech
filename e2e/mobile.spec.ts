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

test.describe("carnet mobile — Épure + En ce moment", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("affiche En ce moment, recherche + Filtres sans ascenseur horizontal et cartes compactes", async ({
    page,
    request,
  }) => {
    await prepareMobilePage(page, request);
    await page.emulateMedia({ reducedMotion: "reduce" });

    // Bandeau En ce moment visible pour la lecture en cours (Sapiens)
    await expect(page.getByRole("heading", { name: "En ce moment" })).toBeVisible();
    await expect(page.locator(".now-card")).toHaveCount(1);

    const geometry = (await page.evaluate(`(() => {
      const list = document.querySelector(".books")?.getBoundingClientRect();
      const first = document.querySelector(".book-item")?.getBoundingClientRect();
      const cover = document.querySelector(".book-item > .cover");
      const status = document.querySelector(".book-item .status-select__control");
      const filterBtn = document.querySelector("#filter-toggle")?.getBoundingClientRect();
      const controlsTop = document.querySelector(".controls-top");
      return {
        listTop: list?.top ?? -1,
        bandHeight: document.querySelector(".mobile-theme-band")?.getBoundingClientRect().height ?? -1,
        bandWidth: document.querySelector(".mobile-theme-band")?.getBoundingClientRect().width ?? -1,
        firstBottom: first?.bottom ?? -1,
        viewportHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        filterBtnRight: filterBtn?.right ?? -1,
        filterBtnWidth: filterBtn?.width ?? 0,
        controlsOverflow: controlsTop ? controlsTop.scrollWidth > controlsTop.clientWidth + 1 : true,
        siteHeader: document.querySelector(".site-header") !== null,
        masthead: document.querySelector(".masthead") !== null,
        grid: document.querySelector(".books") !== null,
        mobileList: document.querySelector(".mobile-book-list") !== null,
        columns: document.querySelector(".books")
          ? getComputedStyle(document.querySelector(".books")).gridTemplateColumns.split(" ").length
          : 0,
        coverHeight: cover?.getBoundingClientRect().height ?? -1,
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
      filterBtnRight: number;
      filterBtnWidth: number;
      controlsOverflow: boolean;
      siteHeader: boolean;
      masthead: boolean;
      grid: boolean;
      mobileList: boolean;
      columns: number;
      coverHeight: number;
      statusHeight: number;
    };

    const illustrationHeight = (geometry.bandWidth * 104) / 168;
    expect(Math.abs(geometry.bandHeight - illustrationHeight)).toBeLessThan(2);
    expect(geometry.firstBottom).toBeLessThan(geometry.viewportHeight);
    expect(geometry.firstBottom).toBeGreaterThan(0);
    // Zéro débordement horizontal et bouton Filtres entièrement visible dans la largeur de l'écran
    expect(geometry.viewportWidth).toBe(390);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(390);
    expect(geometry.controlsOverflow).toBe(false);
    expect(geometry.filterBtnWidth).toBeGreaterThan(50);
    expect(geometry.filterBtnRight).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.siteHeader).toBe(false);
    expect(geometry.masthead).toBe(false);
    expect(geometry.grid).toBe(true);
    expect(geometry.mobileList).toBe(false);
    expect(geometry.columns).toBe(1);
    expect(geometry.coverHeight).toBeLessThanOrEqual(66);
    expect(geometry.statusHeight).toBeGreaterThanOrEqual(24);
    expect(geometry.statusHeight).toBeLessThanOrEqual(32);
    await expectTouchControlsAtLeast16(page);

    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(accessibility.violations).toEqual([]);

    // Défilement : la barre supérieure passe en mode compact collé en haut
    await page.evaluate("window.scrollTo(0, 500)");
    await expect.poll(async () => JSON.parse(await page.evaluate(
      `JSON.stringify({
        bar: Math.round(document.querySelector(".mobile-appbar")?.getBoundingClientRect().top ?? 0),
        band: Math.round(document.querySelector(".mobile-theme-band")?.getBoundingClientRect().top ?? 0),
      })`,
    ))).toEqual({ bar: 0, band: -500 });
    await expect(page.locator(".mobile-appbar")).toHaveClass(/is-scrolled/);
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();

    // Recherche directe + En ce moment s'efface automatiquement
    await page.evaluate("window.scrollTo(0, 0)");
    await page.getByRole("searchbox").fill("Dune");
    await expect(page.getByRole("heading", { name: "En ce moment" })).toHaveCount(0);

    // Feuille Filtres et tri
    await page.getByRole("button", { name: /^Filtres/ }).click();
    const dialog = page.getByRole("dialog", { name: "Filtres et tri" });
    await expectTouchControlsAtLeast16(page, "dialog[open]");
    const controlsAccessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(controlsAccessibility.violations).toEqual([]);
    await expect(dialog.getByRole("button", { name: "Voir 1 livre" })).toBeVisible();
    await dialog.getByRole("radio", { name: /Lus/ }).check();
    await dialog.getByRole("checkbox", { name: /#classique/ }).check();
    await dialog.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.locator(".results-count")).toContainText("1 résultat");
    await expect(page.locator(".books")).toBeVisible();
    await expect(page.locator(".book-title")).toHaveText(["Dune"]);
  });

  test("l'espace Réglages unifié (Bibliothèques, Emplacements, Apparence) et l'ajout restent accessibles", async ({
    page,
    request,
  }) => {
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

    const nav = page.getByRole("navigation", { name: "Navigation principale" });
    await nav.getByRole("button", { name: /^Réglages/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
    await expect(page.getByText("Le salon", { exact: true })).toBeVisible();
    const settingsAccessibility = await new AxeBuilder({ page }).analyze();
    expect(settingsAccessibility.violations).toEqual([]);

    // Fiche bibliothèque cliquable avec stats
    await page.getByRole("button", { name: /Ouvrir la fiche de Le salon/ }).click();
    await expect(page.getByRole("heading", { name: "Le salon" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Voir 1 livre/ })).toBeVisible();

    // Onglet Emplacements inline
    await page.getByRole("tab", { name: "Emplacements" }).click();
    await expect(page.getByRole("heading", { name: "Emplacements" })).toBeVisible();

    // Onglet Apparence + Installer l'application
    await page.getByRole("tab", { name: "Apparence" }).click();
    await expect(page.getByText("Alex mobile")).toBeVisible();
    await page.getByRole("button", { name: "Installer l’application" }).click();
    const install = page.getByRole("dialog", { name: "Installer Mediatech" });
    await expect(install).toBeVisible();
    const installAccessibility = await new AxeBuilder({ page }).include("dialog.dialog--small").analyze();
    expect(installAccessibility.violations).toEqual([]);
    await install.getByText("Fermer").click();
    await expect(install).toBeHidden();

    // Retour au Carnet puis ajout d'un livre
    await nav.getByRole("button", { name: "Carnet", exact: true }).click();
    await page.getByRole("button", { name: "Ajouter un livre" }).click();
    const add = page.getByRole("dialog", { name: "Ajouter un livre" });
    await expect(add).toBeVisible();
    await expect(
      add.getByRole("button", { name: /Scanner l’ISBN avec la caméra/ }),
    ).toBeFocused();
    const cameraUpload = add.getByLabel("Prendre une photo");
    await expect(cameraUpload).toBeVisible();
    await expect(cameraUpload).toHaveAttribute("capture", "environment");
    const addAccessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(addAccessibility.violations).toEqual([]);
    await add.getByRole("button", { name: "Annuler" }).click();
  });

  test("les tags trop nombreux restent dans la carte sans débordement horizontal", async ({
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
      return {
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        tagOverflow: cardRect
          ? tags.some((tag) => {
              const rect = tag.getBoundingClientRect();
              return rect.right > cardRect.right + 0.5 || rect.left < cardRect.left - 0.5;
            })
          : true,
      };
    })()`)) as {
      scrollWidth: number;
      viewportWidth: number;
      tagOverflow: boolean;
    };
    expect(geometry.viewportWidth).toBe(390);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(390);
    expect(geometry.tagOverflow).toBe(false);
  });

  test("plusieurs lectures En ce moment n'élargissent pas le viewport Android : bouton +, illustration et menus restent à l'écran", async ({
    page,
    request,
  }) => {
    const account = await createAccount(request, "Alex Android");
    await attachSession(page, account);
    const libraryId = await firstLibraryId(request);
    for (const book of [
      { title: "Dune — édition intégrale", author: "Frank Herbert", status: "reading" },
      { title: "Sapiens", author: "Yuval Noah Harari", status: "reading" },
      { title: "Le Problème à trois corps", author: "Liu Cixin", status: "reading" },
      { title: "Hypérion", author: "Dan Simmons", status: "reading" },
      { title: "La Peste", author: "Albert Camus", status: "to-read" },
    ]) {
      const response = await request.post(`/api/libraries/${libraryId}/books`, { data: book });
      expect(response.status()).toBe(201);
    }

    for (const screenWidth of [390, 320]) {
      await page.setViewportSize({ width: screenWidth, height: 800 });
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
      await expect(page.locator(".now-card")).toHaveCount(4);

      const layout = (await page.evaluate(`(() => {
        const addBtn = document.querySelector(".mobile-appbar__action--add")?.getBoundingClientRect();
        const band = document.querySelector(".mobile-theme-band")?.getBoundingClientRect();
        const nav = document.querySelector(".mobile-bottom-nav")?.getBoundingClientRect();
        const strip = document.querySelector(".now-strip");
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          docScrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          scale: window.visualViewport?.scale ?? 1,
          addLeft: addBtn?.left ?? -1,
          addRight: addBtn?.right ?? -1,
          addBottom: addBtn?.bottom ?? -1,
          bandLeft: band?.left ?? -1,
          bandWidth: band?.width ?? -1,
          navLeft: nav?.left ?? -1,
          navRight: nav?.right ?? -1,
          navTop: nav?.top ?? -1,
          navBottom: nav?.bottom ?? -1,
          stripClientWidth: strip?.clientWidth ?? 0,
          stripScrollWidth: strip?.scrollWidth ?? 0,
        };
      })()`)) as {
        innerWidth: number;
        innerHeight: number;
        docScrollWidth: number;
        bodyScrollWidth: number;
        scale: number;
        addLeft: number;
        addRight: number;
        addBottom: number;
        bandLeft: number;
        bandWidth: number;
        navLeft: number;
        navRight: number;
        navTop: number;
        navBottom: number;
        stripClientWidth: number;
        stripScrollWidth: number;
      };

      expect(layout.innerWidth).toBe(screenWidth);
      expect(layout.docScrollWidth).toBeLessThanOrEqual(screenWidth);
      expect(layout.bodyScrollWidth).toBeLessThanOrEqual(screenWidth);
      expect(layout.scale).toBe(1);
      expect(layout.addLeft).toBeGreaterThan(0);
      expect(layout.addRight).toBeLessThanOrEqual(screenWidth);
      expect(layout.addBottom).toBeLessThan(layout.innerHeight);
      expect(Math.round(layout.bandLeft)).toBe(0);
      expect(Math.round(layout.bandWidth)).toBe(screenWidth);
      expect(Math.round(layout.navLeft)).toBe(0);
      expect(Math.round(layout.navRight)).toBe(screenWidth);
      expect(layout.navTop).toBeGreaterThan(0);
      expect(layout.navBottom).toBeLessThanOrEqual(layout.innerHeight + 1);
      expect(layout.stripClientWidth).toBeLessThanOrEqual(screenWidth);
      expect(layout.stripScrollWidth).toBeGreaterThan(layout.stripClientWidth);
    }
  });
});
