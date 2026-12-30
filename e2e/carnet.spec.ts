import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  E2E_BASE_URL,
  attachSession,
  createAccount,
  registerViaUi,
} from "./helpers.js";
import { fakeIsbnCameraScript } from "./fake-camera.js";

let defaultLibraryId = "";

async function seedBook(request: APIRequestContext, payload: Record<string, unknown>): Promise<string> {
  const response = await request.post(`/api/libraries/${defaultLibraryId}/books`, { data: payload });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

async function openAddDialog(page: Page) {
  await page.getByRole("button", { name: "Ajouter un livre" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un livre" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Scanner l’ISBN avec la caméra/ }),
  ).toBeFocused();
  return dialog;
}

async function openSettings(page: Page) {
  await page.getByRole("button", { name: /^Réglages/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
}

async function openCarnet(page: Page) {
  await page.getByRole("button", { name: "Carnet", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
}

async function openFilters(page: Page) {
  await page.getByRole("button", { name: /^Filtres/ }).click();
  const dialog = page.getByRole("dialog", { name: "Filtres et tri" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("comptes et bibliothèques", () => {
  test("inscription, création d'une bibliothèque, rechargement, déconnexion et reconnexion", async ({ page }) => {
    const account = await registerViaUi(page);
    await expect(page.getByRole("heading", { name: "Commencez votre carnet." })).toBeVisible();

    await openSettings(page);
    await page.getByRole("button", { name: "Nouvelle bibliothèque" }).click();
    await page.getByLabel("Nom de la nouvelle bibliothèque").fill("Romans");
    await page.getByRole("button", { name: "Créer", exact: true }).click();
    await expect(page.getByText("Mon carnet", { exact: true })).toBeVisible();
    await expect(page.getByText("Romans", { exact: true })).toBeVisible();
    await openCarnet(page);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await openSettings(page);
    await expect(page.getByText("Mon carnet", { exact: true })).toBeVisible();
    await expect(page.getByText("Romans", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
    await page.getByLabel("Adresse e-mail", { exact: true }).fill(account.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await openSettings(page);
    await expect(page.getByText("Mon carnet", { exact: true })).toBeVisible();
    await expect(page.getByText("Romans", { exact: true })).toBeVisible();
  });

  test("le formulaire reste ouvert après Échap et retrouve son brouillon après rechargement", async ({ page }) => {
    await registerViaUi(page);
    await page.getByRole("button", { name: "Ajouter un livre" }).click();
    const dialog = page.getByRole("dialog", { name: "Ajouter un livre" });
    await dialog.getByLabel("Titre", { exact: true }).fill("Le Hobbit");
    await dialog.getByLabel("Auteur", { exact: true }).fill("J. R. R. Tolkien");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();

    await page.reload();
    const restored = page.getByRole("dialog", { name: "Ajouter un livre" });
    await expect(restored).toBeVisible();
    await expect(restored.getByLabel("Titre", { exact: true })).toHaveValue("Le Hobbit");
    await expect(restored.getByLabel("Auteur", { exact: true })).toHaveValue("J. R. R. Tolkien");
    await restored.getByRole("button", { name: "Annuler" }).click();
    await expect(restored).toBeHidden();

    await page.reload();
    await expect(page.getByRole("dialog", { name: "Ajouter un livre" })).toHaveCount(0);
  });

  test("partage une bibliothèque avec un autre compte et garde un suivi de lecture par membre", async ({ browser }) => {
    const contextA = await browser.newContext({ baseURL: E2E_BASE_URL });
    const contextB = await browser.newContext({ baseURL: E2E_BASE_URL });
    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();
      await registerViaUi(pageA, "Compte A");
      const accountB = await registerViaUi(pageB, "Compte B");

      await pageA.getByRole("button", { name: "Ajouter un livre" }).click();
      const addDialog = pageA.getByRole("dialog", { name: "Ajouter un livre" });
      await addDialog.getByLabel("Titre", { exact: true }).fill("Dune");
      await addDialog.getByLabel("Auteur", { exact: true }).fill("Frank Herbert");
      await addDialog.getByRole("button", { name: "Ajouter le livre" }).click();
      await expect(addDialog).toBeHidden();
      await expect(pageA.getByRole("heading", { name: "Dune" })).toBeVisible();
      await pageA.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
      const panelA = pageA.getByRole("dialog", { name: "Dune" });
      await panelA.locator("label[for='ps-reading']").click();
      await expect(panelA.locator("#ps-reading")).toBeChecked();
      await panelA.getByRole("button", { name: "Fermer la fiche" }).click();
      await expect(pageA.getByText("1 livre · 1 en cours · 0 lu")).toBeVisible();

      await openSettings(pageA);
      await pageA.getByRole("button", { name: /Ouvrir la fiche de Mon carnet/ }).click();
      await pageA.getByLabel("Adresse e-mail à inviter").fill(accountB.email);
      await pageA.getByRole("button", { name: "Inviter" }).click();
      await expect(pageA.getByText(accountB.email, { exact: true })).toBeVisible();
      await openCarnet(pageA);

      await pageB.reload();
      await expect(pageB.getByRole("heading", { name: "Invitations en attente" })).toBeVisible();
      await pageB.getByRole("button", { name: /Accepter l’invitation/ }).click();
      await expect(pageB.getByRole("heading", { name: "Invitations en attente" })).toHaveCount(0);
      await expect(pageB.getByRole("heading", { name: "Dune" })).toBeVisible();
      await expect(pageB.getByText("1 livre · 0 en cours · 0 lu")).toBeVisible();

      await pageB.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
      const panelB = pageB.getByRole("dialog", { name: "Dune" });
      await panelB.locator("label[for='ps-read']").click();
      await expect(panelB.locator("#ps-read")).toBeChecked();
      await panelB.getByRole("button", { name: "Fermer la fiche" }).click();
      await expect(pageB.getByText("1 livre · 0 en cours · 1 lu")).toBeVisible();

      await pageA.reload();
      await expect(pageA.getByText("1 livre · 1 en cours · 0 lu")).toBeVisible();
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("définit une bibliothèque partagée comme bibliothèque par défaut", async ({ browser }) => {
    const contextA = await browser.newContext({ baseURL: E2E_BASE_URL });
    const contextB = await browser.newContext({ baseURL: E2E_BASE_URL });
    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();
      await registerViaUi(pageA, "Compte A");
      const accountB = await registerViaUi(pageB, "Compte B");

      await openSettings(pageA);
      await pageA.getByRole("button", { name: /Ouvrir la fiche de Mon carnet/ }).click();
      await pageA.getByLabel("Adresse e-mail à inviter").fill(accountB.email);
      await pageA.getByRole("button", { name: "Inviter" }).click();
      await expect(pageA.getByText(accountB.email, { exact: true })).toBeVisible();

      await pageB.reload();
      await pageB.getByRole("button", { name: /Accepter l’invitation/ }).click();
      await expect(pageB.getByRole("heading", { name: "Invitations en attente" })).toHaveCount(0);

      const librariesB = (await (await pageB.context().request.get("/api/libraries")).json()) as Array<{
        id: string;
        role: string;
      }>;
      const shared = librariesB.find((library) => library.role === "member");
      if (!shared) throw new Error("Bibliothèque partagée introuvable.");

      await openSettings(pageB);
      await pageB.getByRole("button", { name: /Ouvrir la fiche de Mon carnet \(Compte A\)/ }).click();
      await pageB.getByRole("button", { name: "Définir par défaut" }).click();
      await expect(pageB.getByText("Par défaut", { exact: true })).toBeVisible();

      await pageB.reload();
      await expect(pageB.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
      await pageB.getByRole("button", { name: "Ajouter un livre" }).click();
      const addDialog = pageB.getByRole("dialog", { name: "Ajouter un livre" });
      await expect(addDialog.getByLabel("Bibliothèque", { exact: true })).toHaveValue(shared.id);
      await addDialog.getByRole("button", { name: "Annuler" }).click();

      const librariesAFromApi = (await (await pageA.context().request.get("/api/libraries")).json()) as Array<{
        isDefault: boolean;
      }>;
      expect(librariesAFromApi[0]?.isDefault).toBe(true);

      await pageB.getByRole("button", { name: "Se déconnecter" }).click();
      await pageB.getByLabel("Adresse e-mail", { exact: true }).fill(accountB.email);
      await pageB.getByLabel("Mot de passe", { exact: true }).fill(accountB.password);
      await pageB.getByRole("button", { name: "Se connecter" }).click();
      await expect(pageB.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
      await pageB.getByRole("button", { name: "Ajouter un livre" }).click();
      const reconnectedAddDialog = pageB.getByRole("dialog", { name: "Ajouter un livre" });
      await expect(reconnectedAddDialog.getByLabel("Bibliothèque", { exact: true })).toHaveValue(shared.id);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("isole les bibliothèques de deux comptes", async ({ browser }) => {
    const contextA = await browser.newContext({ baseURL: E2E_BASE_URL });
    const contextB = await browser.newContext({ baseURL: E2E_BASE_URL });
    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();
      await registerViaUi(pageA, "Compte A");
      await registerViaUi(pageB, "Compte B");

      await openSettings(pageA);
      await pageA.getByRole("button", { name: "Nouvelle bibliothèque" }).click();
      await pageA.getByLabel("Nom de la nouvelle bibliothèque").fill("Privée A");
      await pageA.getByRole("button", { name: "Créer", exact: true }).click();
      await expect(pageA.getByText("Privée A", { exact: true })).toBeVisible();

      const librariesA = await (await pageA.context().request.get("/api/libraries")).json() as Array<{ id: string; name: string }>;
      const privateA = librariesA.find((library) => library.name === "Privée A");
      if (!privateA) throw new Error("Bibliothèque privée introuvable.");
      const librariesB = await (await pageB.context().request.get("/api/libraries")).json() as Array<{ name: string }>;
      expect(librariesB.map((library) => library.name)).toEqual(["Mon carnet"]);
      await expect(pageB.getByText("Privée A")).toHaveCount(0);
      await openSettings(pageB);
      await expect(pageB.getByText("Mon carnet", { exact: true })).toBeVisible();
      await expect(pageB.getByText("Privée A")).toHaveCount(0);

      const foreignRead = await pageB.context().request.get(`/api/libraries/${privateA.id}`);
      expect(foreignRead.status()).toBe(404);
      const foreignWrite = await pageB.context().request.post(`/api/libraries/${privateA.id}/books`, {
        data: { title: "Intrusion" },
      });
      expect(foreignWrite.status()).toBe(404);
      const foreignList = await pageB.context().request.get(`/api/libraries/${privateA.id}/books`);
      expect(foreignList.status()).toBe(404);
      await expect(pageA.getByText("Privée A", { exact: true })).toBeVisible();
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});

test.describe("carnet authentifié", () => {
  test.beforeEach(async ({ page, request }) => {
    const account = await createAccount(request);
    await attachSession(page, account);
    const response = await request.get("/api/libraries");
    expect(response.ok()).toBeTruthy();
    const libraries = (await response.json()) as Array<{ id: string; name: string }>;
    defaultLibraryId = libraries.find((library) => library.name === "Mon carnet")?.id ?? "";
    expect(defaultLibraryId).not.toBe("");
    // Les tests d'ajout saisissent des ISBN : on évite tout appel réel aux fournisseurs
    // de couvertures. Les tests qui vérifient une couverture particulière posent leur propre route.
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    await page.route("**/api/covers/isbn/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.endsWith("/resolve")) {
        const isbn = pathname.split("/")[4] ?? "";
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ cover: `/api/covers/isbn/${isbn}` }),
        });
        return;
      }
      if (pathname.endsWith("/meta")) {
        await route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({ error: "Aucune couverture trouvée pour cet ISBN." }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "image/png", body: image });
    });
  });

  test("affiche, filtre et ajoute un livre dans les bibliothèques accessibles", async ({
    page,
    request,
  }) => {
    const createdLibrary = await request.post("/api/libraries", {
      data: { name: "BD" },
    });
    expect(createdLibrary.status()).toBe(201);
    const bd = (await createdLibrary.json()) as { id: string; name: string };
    const defaultBook = await request.post(`/api/libraries/${defaultLibraryId}/books`, {
      data: { title: "Dune", author: "Frank Herbert", tags: ["classique"] },
    });
    expect(defaultBook.status()).toBe(201);
    const bdBook = await request.post(`/api/libraries/${bd.id}/books`, {
      data: { title: "Le Hobbit", author: "J. R. R. Tolkien", tags: ["fantasy"] },
    });
    expect(bdBook.status()).toBe(201);

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Le Hobbit" })).toBeVisible();

    let filters = await openFilters(page);
    await filters.getByRole("radio", { name: /^BD,/ }).check();
    await filters.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(filters).toBeHidden();
    await expect(page.getByRole("heading", { name: "Le Hobbit" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dune" })).toHaveCount(0);

    filters = await openFilters(page);
    await filters.getByRole("radio", { name: /Tous les emplacements/ }).check();
    await filters.getByRole("button", { name: "Voir 2 livres" }).click();
    await expect(filters).toBeHidden();
    await page.getByRole("button", { name: "Ajouter un livre" }).click();
    const addDialog = page.getByRole("dialog", { name: "Ajouter un livre" });
    await expect(addDialog.getByLabel("Bibliothèque", { exact: true })).toHaveValue(defaultLibraryId);
    await addDialog.getByLabel("Tags", { exact: true }).click();
    await expect(addDialog.getByRole("option", { name: "fantasy" })).toBeVisible();
    await expect(addDialog.getByRole("option", { name: "classique" })).toBeVisible();
    await page.keyboard.press("Escape");
    await addDialog.getByLabel("Titre", { exact: true }).fill("Le Hobbit");
    await expect(addDialog.getByRole("option", { name: "Le Hobbit" })).toHaveCount(0);
    await addDialog.getByLabel("Bibliothèque", { exact: true }).selectOption({ label: "BD" });
    await addDialog.getByLabel("Titre", { exact: true }).fill("Watchmen");
    await addDialog.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(page.getByRole("heading", { name: "Watchmen" })).toBeVisible();
    const bdBooks = (await (await request.get(`/api/libraries/${bd.id}/books`)).json()) as Array<{
      title: string;
    }>;
    expect(bdBooks.map((book) => book.title)).toContain("Watchmen");
  });

  test("parcours complet : ajout, recherche, fiche, statut, note, avis, modification, retrait", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Commencez votre carnet." })).toBeVisible();

    const dialog = await openAddDialog(page);
    await dialog.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Le titre est obligatoire.");
    await dialog.getByLabel("Titre", { exact: true }).fill("La Peste");
    await dialog.getByLabel("Auteur", { exact: true }).fill("Albert Camus");
    await dialog.getByLabel("ISBN", { exact: true }).fill("9782070360420");
    await dialog.getByLabel("Tags", { exact: true }).fill("classique, philosophie");
    await dialog.getByLabel("Description", { exact: true }).fill("Une épidémie à Oran.");
    await dialog.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await expect(page.getByText("1 livre · 0 en cours · 0 lu")).toBeVisible();

    const search = page.getByRole("searchbox", { name: /Rechercher dans tous les livres/ });
    await search.fill("épidémie");
    await expect(page.getByText(/1 résultat pour/)).toBeVisible();
    await page.getByRole("button", { name: "Effacer la recherche" }).click();
    await expect(search).toHaveValue("");

    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const panel = page.getByRole("dialog", { name: "La Peste" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Une épidémie à Oran.")).toBeVisible();

    await panel.locator("label[for='ps-reading']").click();
    await expect(panel.getByText("Commencé le")).toBeVisible();
    await expect(panel.locator("#ps-reading")).toBeChecked();

    await panel.locator("label[for='rating-4']").click();
    await expect(panel.getByText("4 sur 5")).toBeVisible();

    await panel.getByLabel("Mon avis").fill("Un livre marquant.");
    await panel.getByRole("button", { name: "Enregistrer" }).click();
    await expect(panel.getByText("Avis enregistré.")).toBeVisible();

    await panel.getByRole("button", { name: "Modifier" }).click();
    const editDialog = page.getByRole("dialog", { name: "Modifier le livre" });
    await expect(editDialog.getByLabel("Titre", { exact: true })).toBeFocused();
    await expect(editDialog.getByLabel("Titre", { exact: true })).toHaveValue("La Peste");
    await expect(editDialog.getByRole("searchbox")).toHaveCount(0);
    await editDialog.getByLabel("Titre", { exact: true }).fill("La Peste (relu)");
    await editDialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(editDialog).toBeHidden();

    const renamedPanel = page.getByRole("dialog", { name: "La Peste (relu)" });
    await expect(renamedPanel).toBeVisible();
    await expect(renamedPanel.getByRole("heading", { name: "La Peste (relu)" })).toBeVisible();

    await renamedPanel.getByRole("button", { name: "Retirer de la bibliothèque" }).click();
    const confirm = page.getByRole("dialog", { name: /Retirer/ });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Retirer le livre" }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByRole("heading", { name: "Commencez votre carnet." })).toBeVisible();
  });

  test("ajoute un livre par ISBN via la recherche de métadonnées", async ({ page }) => {
    const metadata = {
      title: "1984",
      author: "George Orwell",
      isbn: "9782070368228",
      description: "Un monde surveillé par Big Brother.",
      tags: ["science-fiction", "dystopie"],
      cover: null,
    };
    let searchedIsbn = "";
    await page.route("**/api/metadata/search**", async (route) => {
      searchedIsbn = new URL(route.request().url()).searchParams.get("q") ?? "";
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([metadata]) });
    });

    await page.goto("/");
    const dialog = await openAddDialog(page);
    await dialog.getByLabel("Titre, auteur ou ISBN", { exact: true }).fill("9782070368228");
    await dialog.getByRole("button", { name: "Rechercher", exact: true }).click();
    const result = dialog.getByRole("button", { name: /Préremplir le formulaire avec 1984/ });
    await expect(result).toBeVisible();
    await result.click();

    expect(searchedIsbn).toBe("9782070368228");
    await expect(dialog.getByLabel("Titre", { exact: true })).toHaveValue("1984");
    await expect(dialog.getByLabel("Auteur", { exact: true })).toHaveValue("George Orwell");
    await expect(dialog.getByLabel("ISBN", { exact: true })).toHaveValue("9782070368228");
    await expect(dialog.locator(".tag-chip .tag__text")).toHaveText([
      "science-fiction",
      "dystopie",
    ]);
    await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue("Un monde surveillé par Big Brother.");
    await dialog.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(page.getByRole("heading", { name: "1984" })).toBeVisible();
  });

  test("recherche les informations manquantes depuis les formulaires d'ajout et de modification", async ({ page }) => {
    const metadata = {
      title: "1984",
      author: "George Orwell",
      isbn: "9782070368228",
      description: "Un monde surveillé par Big Brother.",
      tags: ["science-fiction"],
      cover: null,
    };
    const queries: string[] = [];
    await page.route("**/api/metadata/search**", async (route) => {
      queries.push(new URL(route.request().url()).searchParams.get("q") ?? "");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([metadata]),
      });
    });
    await page.route("**/api/covers/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.endsWith("/resolve")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ cover: "/api/covers/isbn/9782070368228" }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            "base64",
          ),
        });
      }
    });

    await page.goto("/");
    const dialog = await openAddDialog(page);
    await dialog.getByLabel("Titre", { exact: true }).fill("1984");
    await dialog.getByLabel("Auteur", { exact: true }).fill("George Orwell");
    await dialog.getByLabel("ISBN", { exact: true }).fill("9782070368228");
    await dialog.getByRole("button", { name: "Rechercher les informations manquantes" }).click();
    await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue(
      "Un monde surveillé par Big Brother.",
    );
    await expect(dialog.locator(".tag-chip .tag__text")).toHaveText(["science-fiction"]);
    expect(queries).toEqual(["9782070368228"]);
    await dialog.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Ouvrir la fiche de 1984, de George Orwell" }).click();
    const panel = page.getByRole("dialog", { name: "1984" });
    await panel.getByRole("button", { name: "Modifier" }).click();
    const editDialog = page.getByRole("dialog", { name: "Modifier le livre" });
    await editDialog.getByLabel("Description", { exact: true }).fill("");
    await editDialog.getByRole("button", { name: "Rechercher les informations manquantes" }).click();
    await expect(editDialog.getByLabel("Description", { exact: true })).toHaveValue(
      "Un monde surveillé par Big Brother.",
    );
    await expect(
      editDialog.getByText("Information manquante récupérée : description."),
    ).toBeVisible();
    await editDialog.getByRole("button", { name: "Annuler" }).click();
    await expect(editDialog).toBeHidden();
  });

  test("recherche les informations manquantes directement depuis la fiche", async ({ page, request }) => {
    const metadata = {
      title: "1984",
      author: "George Orwell",
      isbn: "9782070368228",
      description: "Un monde surveillé par Big Brother.",
      tags: ["science-fiction"],
      cover: null,
    };
    const queries: string[] = [];
    await page.route("**/api/metadata/search**", async (route) => {
      queries.push(new URL(route.request().url()).searchParams.get("q") ?? "");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([metadata]),
      });
    });
    await page.route("**/api/covers/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.endsWith("/resolve")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ cover: "/api/covers/isbn/9782070368228" }),
        });
      } else if (pathname.endsWith("/meta")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ source: "openlibrary", fetchedAt: "2026-12-26T10:00:00.000Z" }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            "base64",
          ),
        });
      }
    });

    await seedBook(request, {
      title: "1984",
      author: "George Orwell",
      isbn: "9782070368228",
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Ouvrir la fiche de 1984, de George Orwell" }).click();
    const panel = page.getByRole("dialog", { name: "1984" });
    await panel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await panel.getByRole("button", { name: "Rechercher les informations manquantes" }).click();

    await expect(panel.locator("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/isbn/9782070368228",
    );
    await expect(
      panel.getByRole("button", { name: "Rechercher les informations manquantes" }),
    ).toHaveCount(0);
    await panel.getByRole("tab", { name: "Ma lecture" }).click();
    await expect(panel.getByText("Un monde surveillé par Big Brother.")).toBeVisible();
    await expect(panel.getByText("science-fiction")).toBeVisible();
    expect(queries).toEqual(["9782070368228"]);
  });

  test("récupère la couverture et l'emplacement directement à l'ajout", async ({ page, request }) => {
    const locationResponse = await request.post(`/api/libraries/${defaultLibraryId}/locations`, {
      data: { name: "Maison" },
    });
    expect(locationResponse.status()).toBe(201);
    const location = (await locationResponse.json()) as { id: string };

    await page.goto("/");
    const dialog = await openAddDialog(page);
    await dialog.getByLabel("Titre", { exact: true }).fill("L’Étranger");
    await dialog.getByLabel("ISBN", { exact: true }).fill("9782070360024");
    await expect(dialog.getByText("Couverture récupérée et mise en cache.")).toBeVisible();
    await expect(dialog.locator("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/isbn/9782070360024",
    );
    await dialog.getByLabel("Emplacement", { exact: true }).selectOption(location.id);
    await dialog.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(dialog).toBeHidden();

    const books = (await (
      await request.get(`/api/libraries/${defaultLibraryId}/books`)
    ).json()) as Array<{ title: string; cover: string | null; locationId: string | null }>;
    expect(books[0]).toMatchObject({
      title: "L’Étranger",
      cover: "/api/covers/isbn/9782070360024",
      locationId: location.id,
    });
  });

  test("signale un livre déjà présent dans la bibliothèque à l'ajout", async ({ page, request }) => {
    await seedBook(request, {
      title: "La Peste",
      author: "Albert Camus",
      isbn: "9782070368228",
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();

    const dialog = await openAddDialog(page);
    await dialog.getByLabel("Titre", { exact: true }).fill("la peste");
    await expect(
      dialog.getByText("Un livre avec le même titre existe déjà dans la bibliothèque."),
    ).toBeVisible();
    await expect(dialog.getByText("même titre", { exact: true })).toBeVisible();

    await dialog.getByLabel("Titre", { exact: true }).fill("");
    await dialog.getByLabel("ISBN", { exact: true }).fill("9782070368228");
    await expect(dialog.getByText("Ce livre existe déjà dans la bibliothèque.")).toBeVisible();
    await expect(dialog.getByText("même ISBN", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Ajouter le livre" })).toBeEnabled();

    await dialog.getByRole("button", { name: "Annuler" }).click();
    await expect(dialog).toBeHidden();
  });

  test("propose la saisie manuelle quand la caméra est refusée", async ({ page }) => {
    const metadata = {
      title: "La Peste",
      author: "Albert Camus",
      isbn: "9782070368228",
      description: "Une épidémie à Oran.",
      tags: ["roman"],
      cover: null,
    };
    let searchedIsbn = "";
    await page.route("**/api/metadata/search**", async (route) => {
      searchedIsbn = new URL(route.request().url()).searchParams.get("q") ?? "";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([metadata]),
      });
    });
    await page.addInitScript(`(() => {
      const reject = () => Promise.reject(new DOMException("Caméra refusée", "NotAllowedError"));
      if (navigator.mediaDevices) {
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
          configurable: true,
          value: reject,
        });
      } else {
        Object.defineProperty(navigator, "mediaDevices", {
          configurable: true,
          value: { getUserMedia: reject },
        });
      }
    })();`);

    await page.goto("/");
    const dialog = await openAddDialog(page);
    await dialog.getByRole("button", { name: "Scanner l’ISBN avec la caméra" }).click();
    const scanner = page.getByRole("dialog", { name: "Scanner l’ISBN" });
    await expect(scanner).toBeVisible();
    await expect(scanner.getByRole("alert")).toContainText("L’accès à la caméra a été refusé");

    await scanner.getByLabel("Ou saisissez l’ISBN").fill("9782070368228");
    await scanner.getByRole("button", { name: "Utiliser cet ISBN" }).click();

    await expect(scanner).toBeHidden();
    await expect(dialog.getByLabel("Titre", { exact: true })).toHaveValue("La Peste");
    await expect(dialog.getByLabel("Auteur", { exact: true })).toHaveValue("Albert Camus");
    await expect(dialog.getByLabel("ISBN", { exact: true })).toHaveValue("9782070368228");
    expect(searchedIsbn).toBe("9782070368228");
  });

  test("lit un code-barres ISBN avec la caméra et préremplit le formulaire", async ({ page }) => {
    const metadata = {
      title: "La Peste",
      author: "Albert Camus",
      isbn: "9782070368228",
      description: "Une épidémie à Oran.",
      tags: ["roman"],
      cover: null,
    };
    await page.route("**/api/metadata/search**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([metadata]),
      });
    });
    await page.addInitScript(fakeIsbnCameraScript("9782070368228"));

    await page.goto("/");
    const dialog = await openAddDialog(page);
    await dialog.getByRole("button", { name: "Scanner l’ISBN avec la caméra" }).click();
    const scanner = page.getByRole("dialog", { name: "Scanner l’ISBN" });
    await expect(scanner).toBeVisible();
    await expect(scanner).toBeHidden({ timeout: 15_000 });

    await expect(dialog.getByLabel("Titre", { exact: true })).toHaveValue("La Peste");
    await expect(dialog.getByLabel("Auteur", { exact: true })).toHaveValue("Albert Camus");
    await expect(dialog.getByLabel("ISBN", { exact: true })).toHaveValue("9782070368228");
  });

  test("lit un code-barres ISBN pivoté de 90 degrés", async ({ page }) => {
    const metadata = {
      title: "La Peste",
      author: "Albert Camus",
      isbn: "9782070368228",
      description: "Une épidémie à Oran.",
      tags: ["roman"],
      cover: null,
    };
    await page.route("**/api/metadata/search**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([metadata]),
      });
    });
    await page.addInitScript(
      fakeIsbnCameraScript("9782070368228", {
        rotate: 90,
        moduleWidth: 3,
        barHeight: 300,
      }),
    );

    await page.goto("/");
    const dialog = await openAddDialog(page);
    await dialog.getByRole("button", { name: "Scanner l’ISBN avec la caméra" }).click();
    const scanner = page.getByRole("dialog", { name: "Scanner l’ISBN" });
    await expect(scanner).toBeVisible();
    await expect(scanner).toBeHidden({ timeout: 15_000 });

    await expect(dialog.getByLabel("Titre", { exact: true })).toHaveValue("La Peste");
    await expect(dialog.getByLabel("ISBN", { exact: true })).toHaveValue("9782070368228");
  });

  test("filtres et recherche affichent leurs états vides", async ({ page, request }) => {
    await seedBook(request, { title: "Dune", author: "Frank Herbert", status: "read" });
    await seedBook(request, { title: "La Peste", author: "Albert Camus", status: "to-read" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

    await page.getByRole("group", { name: "Filtrer par statut ou prêt" })
      .getByRole("button", { name: /En cours/ })
      .click();
    await expect(page.getByRole("heading", { name: "Aucune lecture en cours." })).toBeVisible();
    await page.getByRole("button", { name: "Voir tous les livres" }).click();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

    await page.getByRole("searchbox", { name: /Rechercher dans tous les livres/ }).fill("introuvable");
    await expect(page.getByRole("heading", { name: "Aucun livre ne correspond à votre recherche." })).toBeVisible();
    await page.getByRole("button", { name: "Effacer la recherche" }).first().click();
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
  });

  test("filtre, trie et change la vue de la liste, en mémorisant tri et vue", async ({ page, request }) => {
    await seedBook(request, {
      title: "Dune",
      author: "Frank Herbert",
      status: "read",
      rating: 5,
      tags: ["roman", "science-fiction"],
    });
    await seedBook(request, {
      title: "Astérix",
      author: "René Goscinny",
      status: "to-read",
      rating: 4,
      tags: ["bd", "aventure", "humour"],
    });
    await seedBook(request, {
      title: "La Peste",
      author: "Albert Camus",
      status: "to-read",
      tags: ["classique"],
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

    let filters = await openFilters(page);
    await filters.getByRole("checkbox", { name: /#bd/ }).check();
    await filters.getByRole("checkbox", { name: /#humour/ }).check();
    await filters.getByRole("radio", { name: /4 étoiles et plus/ }).check();
    await filters.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(filters).toBeHidden();
    await expect(page.getByRole("heading", { name: "Astérix" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dune" })).toHaveCount(0);
    await expect(page.getByText("1 résultat sur 3 livres")).toBeVisible();
    await expect(page.getByRole("button", { name: "Retirer le filtre bd" })).toBeVisible();

    await page.getByRole("button", { name: "Effacer les filtres" }).click();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Filtres actifs" })).toHaveCount(0);

    await page.getByText("Liste", { exact: true }).click();
    const list = page.getByRole("region", { name: "Liste des livres" });
    await expect(list).toBeVisible();
    filters = await openFilters(page);
    await filters.getByLabel("Trier les livres").selectOption("title-asc");
    await filters.getByRole("button", { name: "Voir 3 livres" }).click();
    await expect(filters).toBeHidden();
    await expect(list.locator(".table-book__title")).toHaveText(["Astérix", "Dune", "La Peste"]);
    await list.getByRole("button", { name: "Livre — Trier par titre" }).click();
    await expect(list.locator(".table-book__title")).toHaveText(["La Peste", "Dune", "Astérix"]);
    await expect(list.getByRole("columnheader", { name: /Livre/ })).toHaveAttribute("aria-sort", "descending");

    await page.reload();
    await expect(page.getByRole("region", { name: "Liste des livres" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Liste" })).toBeChecked();
    await expect(page.locator(".book-table .table-book__title")).toHaveText(["La Peste", "Dune", "Astérix"]);
    await expect(page.locator(".results-count")).toHaveText("3 livres");
    filters = await openFilters(page);
    await expect(filters.getByLabel("Trier les livres")).toHaveValue("title-desc");
    await filters.getByRole("button", { name: "Fermer" }).click();
  });

  test("filtre les livres aux informations manquantes", async ({ page, request }) => {
    const locationResponse = await request.post(`/api/libraries/${defaultLibraryId}/locations`, {
      data: { name: "Maison" },
    });
    expect(locationResponse.status()).toBe(201);
    const location = (await locationResponse.json()) as { id: string };

    await seedBook(request, {
      title: "Livre complet",
      author: "Autrice",
      isbn: "9782070368228",
      tags: ["roman"],
      description: "Un résumé.",
      cover: "https://exemple.test/complet.jpg",
      locationId: location.id,
    });
    await seedBook(request, {
      title: "Livre incomplet",
      author: "Auteur",
      isbn: "9782070360420",
      tags: ["roman"],
      description: "Un résumé.",
      locationId: location.id,
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Livre complet" })).toBeVisible();

    const filters = await openFilters(page);
    await filters.getByRole("radio", { name: /Informations manquantes/ }).check();
    await filters.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(filters).toBeHidden();
    await expect(page.getByRole("heading", { name: "Livre incomplet" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Livre complet" })).toHaveCount(0);
    await expect(page.getByText("1 résultat sur 2 livres")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Retirer le filtre Informations manquantes" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Retirer le filtre Informations manquantes" }).click();
    await expect(page.getByRole("heading", { name: "Livre complet" })).toBeVisible();
  });

  test("la feuille de recherche et le choix de vue fonctionnent sur mobile", async ({ page, request }) => {
    await seedBook(request, {
      title: "Dune",
      author: "Frank Herbert",
      status: "read",
      rating: 5,
      tags: ["science-fiction", "aventure"],
    });
    await seedBook(request, {
      title: "Astérix",
      author: "René Goscinny",
      status: "to-read",
      rating: 4,
      tags: ["bd", "aventure", "humour"],
    });
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await expect(page.locator(".books")).toBeVisible();

    let dialog = await openFilters(page);
    await dialog.getByRole("checkbox", { name: /#bd/ }).check();
    await dialog.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".book-title")).toHaveText(["Astérix"]);
    expect(
      await page.evaluate(
        "(() => [...document.querySelectorAll('.book-card__footer')].some((element) => element.scrollWidth > element.clientWidth))()",
      ),
    ).toBe(false);
    const overflow = await page.evaluate(
      "document.documentElement.scrollWidth - document.documentElement.clientWidth",
    );
    expect(overflow).toBe(0);

    dialog = await openFilters(page);
    await dialog.getByText("Liste", { exact: true }).click();
    await dialog.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".mobile-book-link__title")).toHaveText(["Astérix"]);
  });

  test("filtre par statut et Échap ferme la fiche", async ({ page, request }) => {
    await seedBook(request, { title: "Dune", author: "Frank Herbert", status: "read" });
    await seedBook(request, { title: "La Peste", author: "Albert Camus", status: "to-read" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

    await page.getByRole("group", { name: "Filtrer par statut ou prêt" })
      .getByRole("button", { name: /À lire/ })
      .click();
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dune" })).toHaveCount(0);

    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    await expect(page.getByRole("dialog", { name: "La Peste" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "La Peste" })).toBeHidden();
  });

  test("la fiche non bloquante bascule entre les livres et le statut se change depuis la carte ou la liste", async ({ page, request }) => {
    await seedBook(request, { title: "Dune", author: "Frank Herbert", status: "read" });
    await seedBook(request, { title: "La Peste", author: "Albert Camus", status: "to-read" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

    await page.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
    const dunePanel = page.getByRole("dialog", { name: "Dune" });
    await expect(dunePanel).toBeVisible();
    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    await expect(page.getByRole("dialog", { name: "La Peste" })).toBeVisible();
    await expect(dunePanel).toHaveCount(0);
    await page.getByRole("heading", { level: 1, name: "Mon carnet" }).click();
    await expect(page.getByRole("dialog", { name: "La Peste" })).toBeHidden();

    await page.getByRole("combobox", { name: "Statut de Dune" }).selectOption("reading");
    await expect(page.getByRole("combobox", { name: "Statut de Dune" })).toHaveValue("reading");
    await expect(page.getByText("2 livres · 1 en cours · 0 lu")).toBeVisible();

    await page.getByText("Liste", { exact: true }).click();
    const list = page.getByRole("region", { name: "Liste des livres" });
    await list.getByRole("combobox", { name: "Statut de La Peste" }).selectOption("read");
    await expect(list.getByRole("combobox", { name: "Statut de La Peste" })).toHaveValue("read");
    await expect(page.getByText("2 livres · 1 en cours · 1 lu")).toBeVisible();
  });

  test("crée des emplacements, range un livre, filtre, recherche et trie par lieu", async ({ page, request }) => {
    await seedBook(request, { title: "Dune", author: "Frank Herbert" });
    await seedBook(request, { title: "Le Hobbit", author: "J.R.R. Tolkien" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

    await openSettings(page);
    await page.getByRole("tab", { name: "Emplacements" }).click();
    await page.getByRole("button", { name: "Ajouter un bâtiment dans Mon carnet" }).click();
    await page.getByLabel("Nom du bâtiment").fill("Maison");
    await page.getByRole("button", { name: "Créer", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ajouter une salle dans Mon carnet › Maison" })).toBeVisible();

    await page.getByRole("button", { name: "Ajouter une salle dans Mon carnet › Maison" }).click();
    await page.getByLabel("Nom du sous-emplacement").fill("Salon");
    await page.getByRole("button", { name: "Créer", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ajouter une étagère dans Mon carnet › Maison › Salon" })).toBeVisible();

    await page.getByRole("button", { name: "Ajouter une étagère dans Mon carnet › Maison › Salon" }).click();
    await page.getByLabel("Nom du sous-emplacement").fill("Étagère A");
    await page.getByRole("button", { name: "Créer", exact: true }).click();
    await expect(page.getByText("Étagère A", { exact: true })).toBeVisible();
    await openCarnet(page);

    await page.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
    const panel = page.getByRole("dialog", { name: "Dune" });
    await panel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await panel.getByLabel("Choisir l’emplacement du livre").selectOption({ label: "Maison › Salon › Étagère A" });
    await expect(panel.getByText(/Mon carnet › Maison › Salon › Étagère A/)).toBeVisible();
    await panel.getByRole("button", { name: "Fermer la fiche" }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByText("Mon carnet › Maison › Salon › Étagère A", { exact: true })).toBeVisible();

    let filters = await openFilters(page);
    await filters.getByRole("radio", { name: /^Mon carnet › Maison,/ }).check();
    await filters.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(filters).toBeHidden();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Le Hobbit" })).toHaveCount(0);

    await page.getByRole("button", { name: "Retirer le filtre d’emplacement" }).click();
    await page.getByRole("searchbox", { name: /Rechercher dans tous les livres/ }).fill("salon");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Le Hobbit" })).toHaveCount(0);
    await page.getByRole("button", { name: "Effacer la recherche" }).first().click();
    filters = await openFilters(page);
    await filters.getByLabel("Trier les livres").selectOption("location");
    await filters.getByRole("button", { name: "Voir 2 livres" }).click();
    await expect(page.locator(".book-title")).toHaveText(["Dune", "Le Hobbit"]);
  });

  test("récupère une couverture manquante depuis sa fiche", async ({ page, request }) => {
    await seedBook(request, {
      title: "La Peste",
      author: "Albert Camus",
      isbn: "9782070360420",
    });
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    await page.route("**/api/covers/**", async (route) => {
      const req = route.request();
      const pathname = new URL(req.url()).pathname;
      if (pathname.endsWith("/resolve")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ cover: "/api/covers/isbn/9782070360420" }),
        });
      } else if (pathname.endsWith("/meta")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ source: "bnf", fetchedAt: "2026-12-26T10:00:00.000Z" }),
        });
      } else {
        await route.fulfill({ status: 200, contentType: "image/png", body: image });
      }
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const panel = page.getByRole("dialog", { name: "La Peste" });
    await expect(panel.getByText("Couverture manquante")).toBeVisible();
    await panel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await panel.getByRole("button", { name: "Récupérer la couverture" }).click();
    await expect(panel.getByText("Couverture manquante")).toHaveCount(0);
    await expect(panel.locator("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/isbn/9782070360420",
    );
    await expect(panel.locator(".panel__cover-credit")).toHaveText(
      /Bibliothèque nationale de France.*26 décembre 2026/,
    );
    await page.reload();
    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const reloaded = page.getByRole("dialog", { name: "La Peste" });
    await expect(reloaded.locator("img.cover__img")).toHaveAttribute(
      "src",
      "/api/covers/isbn/9782070360420",
    );
  });

  test("téléverse une couverture quand la récupération par ISBN est indisponible", async ({ page, request }) => {
    await seedBook(request, {
      title: "La Peste",
      author: "Albert Camus",
      isbn: "9782070360420",
    });
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    await page.route("**/api/covers/isbn/**", async (route) => {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ error: "Le service de couvertures est indisponible." }),
      });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const panel = page.getByRole("dialog", { name: "La Peste" });
    await expect(panel.getByText("Couverture manquante")).toBeVisible();
    await panel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await panel.getByRole("button", { name: "Récupérer la couverture" }).click();
    await expect(panel.getByRole("alert")).toContainText("Le service de couvertures est indisponible.");
    await panel.getByLabel("Téléverser une couverture").setInputFiles({
      name: "couverture.png",
      mimeType: "image/png",
      buffer: image,
    });
    await expect(panel.getByText("Couverture manquante")).toHaveCount(0);
    await expect(panel.locator("img.cover__img")).toHaveAttribute("src", /\/api\/covers\/uploads\//);
    await page.reload();
    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const reloaded = page.getByRole("dialog", { name: "La Peste" });
    await expect(reloaded.locator("img.cover__img")).toHaveAttribute("src", /\/api\/covers\/uploads\//);
  });

  test("redimensionne une couverture de plus de 2 Mo au téléversement", async ({ page, request }) => {
    await seedBook(request, { title: "La Peste", author: "Albert Camus" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const panel = page.getByRole("dialog", { name: "La Peste" });
    await expect(panel.getByText("Couverture manquante")).toBeVisible();

    const base64 = (await page.evaluate(`(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 1200;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas indisponible.");
      const imageData = context.createImageData(canvas.width, canvas.height);
      for (let index = 0; index < imageData.data.length; index += 4) {
        imageData.data[index] = Math.floor(Math.random() * 256);
        imageData.data[index + 1] = Math.floor(Math.random() * 256);
        imageData.data[index + 2] = Math.floor(Math.random() * 256);
        imageData.data[index + 3] = 255;
      }
      context.putImageData(imageData, 0, 0);
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error("Encodage impossible."))),
          "image/png",
        );
      });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 1) {
        binary += String.fromCharCode(bytes[index]);
      }
      return btoa(binary);
    })()`)) as string;
    const image = Buffer.from(base64, "base64");
    expect(image.byteLength).toBeGreaterThan(2_000_000);

    await panel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await panel.getByLabel("Téléverser une couverture").setInputFiles({
      name: "grande.png",
      mimeType: "image/png",
      buffer: image,
    });
    const coverImage = panel.locator("img.cover__img");
    await expect(coverImage).toHaveAttribute("src", /\/api\/covers\/uploads\//);
    const source = await coverImage.getAttribute("src");
    expect(source).not.toBeNull();
    const response = await request.get(source ?? "");
    const stored = await response.body();
    expect(response.headers()["content-type"]).toBe("image/jpeg");
    expect(stored.byteLength).toBeLessThanOrEqual(2_000_000);
  });

  test("accessibilité automatisée de l'accueil et du formulaire d'ajout", async ({ page, request }) => {
    await seedBook(request, {
      title: "Dune",
      author: "Frank Herbert",
      status: "read",
      tags: ["science-fiction"],
      description: "Sur Arrakis.",
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    const homeResults = await new AxeBuilder({ page }).analyze();
    expect(homeResults.violations).toEqual([]);

    const dialog = await openAddDialog(page);
    await expect(dialog.getByLabel("Téléverser une couverture")).toBeVisible();
    await expect(dialog.getByLabel("Prendre une photo")).toBeHidden();
    const dialogResults = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(dialogResults.violations).toEqual([]);
    await dialog.getByRole("button", { name: "Fermer" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
    const panel = page.getByRole("dialog", { name: "Dune" });
    await expect(panel).toBeVisible();
    const panelResults = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(panelResults.violations).toEqual([]);
  });

  test("le carnet reste utilisable sur mobile sans débordement horizontal", async ({ page, request }) => {
    await seedBook(request, { title: "Dune", author: "Frank Herbert", status: "read" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await expect(page.locator(".books")).toBeVisible();
    const overflow = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    expect(overflow).toBe(0);
    const dialog = await openAddDialog(page);
    await expect(dialog.getByLabel("Titre, auteur ou ISBN", { exact: true })).toBeVisible();
    const dialogOverflow = await page.evaluate("(() => { const element = document.querySelector('dialog[open]'); return element ? element.scrollWidth - element.clientWidth : 0; })()");
    expect(dialogOverflow).toBe(0);
  });

  test("enregistre, filtre et rend des prêts et emprunts", async ({ page, request }) => {
    await seedBook(request, { title: "Dune", author: "Frank Herbert" });
    await seedBook(request, { title: "La Peste", author: "Albert Camus" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.locator(".summary")).toContainText("2 livres · 0 en cours · 0 lu");

    await page.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
    const dunePanel = page.getByRole("dialog", { name: "Dune" });
    await dunePanel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await dunePanel.getByLabel("Nom de la personne").fill("Marie");
    await dunePanel.getByLabel("Retour prévu (facultatif)").fill("2099-01-01");
    await dunePanel.getByRole("button", { name: "Enregistrer le prêt" }).click();
    await expect(dunePanel.getByText(/Prêté à Marie/)).toBeVisible();
    await expect(page.locator(".summary")).toContainText("1 prêté");
    await dunePanel.getByRole("button", { name: "Fermer la fiche" }).click();

    let filters = await openFilters(page);
    await filters.getByRole("radio", { name: /Prêtés/ }).check();
    await filters.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(filters).toBeHidden();
    await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "La Peste" })).toHaveCount(0);
    await page.getByRole("button", { name: "Retirer le filtre Prêtés" }).click();
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();

    await page.getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" }).click();
    const pestePanel = page.getByRole("dialog", { name: "La Peste" });
    await pestePanel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await pestePanel.getByLabel("Sens du prêt").selectOption("borrowed");
    await pestePanel.getByLabel("Nom de la personne").fill("Paul");
    await pestePanel.getByLabel("Date du prêt").fill("2020-01-01");
    await pestePanel.getByLabel("Retour prévu (facultatif)").fill("2020-02-01");
    await pestePanel.getByRole("button", { name: "Enregistrer le prêt" }).click();
    await expect(pestePanel.getByText(/En retard · Emprunté à Paul/)).toBeVisible();
    await expect(page.locator(".summary")).toContainText("1 emprunté");
    await pestePanel.getByRole("button", { name: "Fermer la fiche" }).click();

    filters = await openFilters(page);
    await filters.getByRole("radio", { name: /En retard/ }).check();
    await filters.getByRole("button", { name: "Voir 1 livre" }).click();
    await expect(filters).toBeHidden();
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dune" })).toHaveCount(0);
    await page.getByRole("button", { name: "Retirer le filtre En retard" }).click();

    await page.getByRole("button", { name: "Ouvrir la fiche de Dune, de Frank Herbert" }).click();
    await dunePanel.getByRole("tab", { name: /Exemplaire & prêt/ }).click();
    await dunePanel.getByRole("button", { name: "Marquer comme rendu" }).click();
    await expect(dunePanel.getByLabel("Nom de la personne")).toBeVisible();
    await expect(dunePanel.getByText(/Prêté à Marie · rendu le/)).toBeVisible();
    await expect(page.locator(".summary")).not.toContainText("1 prêté");
  });
});
