import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { attachSession, createAccount } from "./helpers.js";

interface AssistantData {
  readonly defaultLibraryId: string;
  readonly secondLibraryId: string;
}

async function seedAssistantData(
  request: APIRequestContext,
  page: Page,
): Promise<AssistantData> {
  const account = await createAccount(request, "Assistant E2E");
  await attachSession(page, account);
  const librariesResponse = await request.get("/api/libraries");
  expect(librariesResponse.ok()).toBe(true);
  const libraries = (await librariesResponse.json()) as Array<{ id: string }>;
  const defaultLibraryId = libraries[0]?.id;
  if (!defaultLibraryId) throw new Error("Bibliothèque par défaut absente.");

  const created = await request.post("/api/libraries", { data: { name: "Romans" } });
  expect(created.status()).toBe(201);
  const secondLibraryId = ((await created.json()) as { id: string }).id;

  const building = await request.post(`/api/libraries/${defaultLibraryId}/locations`, {
    data: { name: "Maison" },
  });
  expect(building.status()).toBe(201);
  const room = await request.post(`/api/libraries/${defaultLibraryId}/locations`, {
    data: { name: "Chambre", parentId: ((await building.json()) as { id: string }).id },
  });
  expect(room.status()).toBe(201);
  const shelf = await request.post(`/api/libraries/${defaultLibraryId}/locations`, {
    data: { name: "Étagère A", parentId: ((await room.json()) as { id: string }).id },
  });
  expect(shelf.status()).toBe(201);
  const shelfId = ((await shelf.json()) as { id: string }).id;

  const dune = await request.post(`/api/libraries/${defaultLibraryId}/books`, {
    data: {
      title: "Dune",
      author: "Frank Herbert",
      status: "to-read",
      tags: ["roman", "science-fiction"],
      locationId: shelfId,
    },
  });
  expect(dune.status()).toBe(201);
  const dahlia = await request.post(`/api/libraries/${secondLibraryId}/books`, {
    data: {
      title: "Le Dahlia noir",
      author: "James Ellroy",
      status: "to-read",
      tags: ["roman", "polar"],
    },
  });
  expect(dahlia.status()).toBe(201);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
  return { defaultLibraryId, secondLibraryId };
}

test.describe("bibliothécaire — desktop", () => {
  test("cherche dans toutes les bibliothèques et ouvre le livre trouvé", async ({
    page,
    request,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await seedAssistantData(request, page);
    await page.getByRole("button", { name: "Bibliothécaire" }).click();
    const assistant = page.getByRole("dialog", { name: "Le bibliothécaire" });
    await expect(assistant).toBeVisible();
    await expect(
      assistant.getByText("Bibliothèques accessibles et catalogues externes"),
    ).toBeVisible();
    const accessibility = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(accessibility.violations).toEqual([]);

    await assistant.getByLabel("Votre question").fill("Un polar");
    await assistant.getByRole("button", { name: "Envoyer la question" }).click();
    const card = assistant.getByRole("button", { name: /Le Dahlia noir/ });
    await expect(card).toBeVisible();
    await expect(assistant.getByText("2 bibliothèques · 2 livres")).toBeVisible();
    await expect(assistant.getByText("Réponse locale")).toBeVisible();
    const answerAccessibility = await new AxeBuilder({ page })
      .include("dialog[open]")
      .analyze();
    expect(answerAccessibility.violations).toEqual([]);
    await expect(card).toContainText("Romans");
    await card.click();

    await expect(assistant).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Le Dahlia noir" })).toBeVisible();
  });

  test("dicte une question avec la reconnaissance vocale du navigateur", async ({
    page,
    request,
  }) => {
    await page.addInitScript(`(() => {
      class FakeRecognition {
        constructor() {
          this.lang = "";
          this.continuous = false;
          this.interimResults = false;
          this.maxAlternatives = 1;
          this.onresult = null;
          this.onerror = null;
          this.onend = null;
        }
        start() {
          window.__assistantRecognition = this;
        }
        stop() {
          if (this.onend) this.onend();
        }
      }
      Object.defineProperty(window, "SpeechRecognition", {
        value: FakeRecognition,
        configurable: true,
      });
    })();`);
    await seedAssistantData(request, page);
    await page.getByRole("button", { name: "Bibliothécaire" }).click();
    const assistant = page.getByRole("dialog", { name: "Le bibliothécaire" });
    await assistant.getByRole("button", { name: "Parler" }).click();
    await expect(assistant.getByRole("button", { name: "J’écoute…" })).toBeVisible();
    const emitVoice = async (transcript: string): Promise<void> => {
      await page.evaluate(`(() => {
        const recognition = window.__assistantRecognition;
        if (!recognition) throw new Error("Reconnaissance vocale absente.");
        recognition.onresult?.({
          results: {
            length: 1,
            item(index) {
              return index === 0
                ? {
                    length: 1,
                    item(alternative) {
                      return alternative === 0
                        ? { transcript: ${JSON.stringify(transcript)} }
                        : null;
                    },
                  }
                : null;
            },
          },
        });
        recognition.onend?.();
      })();`);
    };
    await emitVoice("Où est rangé Dune ?");

    await expect(assistant.getByRole("button", { name: "Parler" })).toBeVisible();
    await expect(assistant.getByText(/Dune se trouve dans Maison › Chambre › Étagère A/)).toBeVisible();
    await expect(assistant.getByRole("button", { name: /Dune/ })).toBeVisible();
    await expect(assistant.getByRole("button", { name: "Parler" })).toBeEnabled();
    await assistant.getByRole("button", { name: "Parler" }).click();
    await expect(assistant.getByRole("button", { name: "J’écoute…" })).toBeVisible();
    await emitVoice("Un polar");
    await expect(assistant.getByRole("button", { name: /Le Dahlia noir/ })).toBeVisible();
  });

  test("dicte sur iOS via l’enregistrement et la transcription serveur", async ({
    page,
    request,
  }) => {
    let transcriptions = 0;
    await page.route("**/api/assistant/transcription", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ available: true }),
        });
        return;
      }
      transcriptions += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ text: "Un polar" }),
      });
    });
    await page.addInitScript(`(() => {
      Object.defineProperty(window.navigator, "userAgent", {
        configurable: true,
        get: () =>
          "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1",
      });
      Object.defineProperty(window.navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
        },
      });
      class FakeMediaRecorder {
        static isTypeSupported() {
          return true;
        }
        constructor(stream, options) {
          this.stream = stream;
          this.mimeType = options?.mimeType || "audio/mp4";
          this.state = "inactive";
          this.ondataavailable = null;
          this.onstop = null;
          this.onerror = null;
        }
        start() {
          this.state = "recording";
        }
        stop() {
          this.state = "inactive";
          this.ondataavailable?.({ data: new Blob(["audio"], { type: this.mimeType }) });
          this.onstop?.();
        }
      }
      Object.defineProperty(window, "MediaRecorder", {
        configurable: true,
        value: FakeMediaRecorder,
      });
    })();`);

    await seedAssistantData(request, page);
    await page.getByRole("button", { name: "Bibliothécaire" }).click();
    const assistant = page.getByRole("dialog", { name: "Le bibliothécaire" });
    await expect(assistant.getByRole("button", { name: "Parler" })).toBeVisible();

    const firstTranscription = page.waitForRequest(
      (candidate) =>
        candidate.url().endsWith("/api/assistant/transcription") &&
        candidate.method() === "POST",
    );
    await assistant.getByRole("button", { name: "Parler" }).click();
    await expect(assistant.getByRole("button", { name: "Arrêter" })).toBeVisible();
    await assistant.getByRole("button", { name: "Arrêter" }).click();
    const firstRequest = await firstTranscription;
    expect(firstRequest.headers()["content-type"]).toBe("audio/mp4");
    expect(firstRequest.postDataBuffer()?.length ?? 0).toBeGreaterThan(0);
    await expect(assistant.getByRole("button", { name: /Le Dahlia noir/ })).toBeVisible();
    await expect(assistant.getByRole("button", { name: "Parler" })).toBeEnabled();

    const secondTranscription = page.waitForRequest(
      (candidate) =>
        candidate.url().endsWith("/api/assistant/transcription") &&
        candidate.method() === "POST",
    );
    await assistant.getByRole("button", { name: "Parler" }).click();
    await expect(assistant.getByRole("button", { name: "Arrêter" })).toBeVisible();
    await assistant.getByRole("button", { name: "Arrêter" }).click();
    await secondTranscription;
    await expect.poll(() => transcriptions).toBe(2);
    await expect(assistant.getByRole("button", { name: "Parler" })).toBeEnabled();
  });

  test("préremplit l’ajout d’un livre hors bibliothèque", async ({ page, request }) => {
    await seedAssistantData(request, page);
    await page.route("**/api/assistant", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          answer: "Les Fourmis est une notice externe.",
          books: [],
          externalBooks: [
            {
              id: "external-1",
              title: "Les Fourmis",
              author: "Bernard Werber",
              isbn: "9782253067377",
              description: "Un roman où les fourmis ont une civilisation.",
              tags: ["roman", "science-fiction"],
              cover: null,
              source: "Open Library",
              reason: "Hors bibliothèque",
            },
          ],
          generatedBy: "local",
          scope: { libraryCount: 2, bookCount: 2 },
        }),
      });
    });
    await page.getByRole("button", { name: "Bibliothécaire" }).click();
    const assistant = page.getByRole("dialog", { name: "Le bibliothécaire" });
    await assistant.getByLabel("Votre question").fill("Tu connais Les Fourmis ?");
    await assistant.getByRole("button", { name: "Envoyer la question" }).click();
    await expect(assistant.getByText("Hors bibliothèque")).toBeVisible();
    await expect(assistant.getByText("Source : Open Library")).toBeVisible();
    await assistant.getByRole("button", { name: /Ajouter à ma bibliothèque/ }).click();

    const form = page.getByRole("dialog", { name: "Ajouter un livre" });
    await expect(form).toBeVisible();
    await expect(form.getByLabel("Titre", { exact: true })).toHaveValue("Les Fourmis");
    await expect(form.getByLabel("Auteur", { exact: true })).toHaveValue("Bernard Werber");
    await expect(form.getByLabel("ISBN", { exact: true })).toHaveValue("9782253067377");
    await expect(form.getByText(/Informations préremplies depuis Open Library/)).toBeVisible();
    await form.getByRole("button", { name: "Ajouter le livre" }).click();
    await expect(form).toBeHidden();
    await assistant.getByRole("button", { name: "Fermer le bibliothécaire" }).click();
    await expect(page.getByRole("heading", { name: "Les Fourmis" })).toBeVisible();
  });
});

test.describe("bibliothécaire — mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("ouvre le panneau plein écran depuis la barre mobile", async ({ page, request }) => {
    await seedAssistantData(request, page);
    await page.getByRole("button", { name: "Ouvrir le bibliothécaire" }).click();
    const assistant = page.getByRole("dialog", { name: "Le bibliothécaire" });
    await expect(assistant).toBeVisible();
    const box = await assistant.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(389);
    expect(box?.height).toBeGreaterThanOrEqual(843);
    const question = assistant.getByLabel("Votre question");
    const questionFontSize = (await page.evaluate(`(() => {
      const input = document.querySelector("dialog.assistant-panel .assistant-input");
      return input ? parseFloat(getComputedStyle(input).fontSize) : 0;
    })()`)) as number;
    expect(questionFontSize).toBeGreaterThanOrEqual(16);
    await question.fill("Où est rangé Dune ?");
    await assistant.getByRole("button", { name: "Envoyer la question" }).click();
    await expect(assistant.getByText(/Dune se trouve dans Maison › Chambre › Étagère A/)).toBeVisible();
    const overflow = await page.evaluate(
      "document.documentElement.scrollWidth - document.documentElement.clientWidth",
    );
    expect(overflow).toBe(0);
  });
});
