import { expect, test } from "@playwright/test";
import { attachSession, createAccount } from "./helpers.js";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

test.describe("photo de description", () => {
  test("remplit la description depuis une photo quand la vision est configurée", async ({
    page,
    request,
  }) => {
    const account = await createAccount(request, "Photo E2E");
    await attachSession(page, account);
    const librariesResponse = await request.get("/api/libraries");
    expect(librariesResponse.ok()).toBe(true);
    const libraries = (await librariesResponse.json()) as Array<{ id: string }>;
    const libraryId = libraries[0]?.id;
    if (!libraryId) throw new Error("Bibliothèque par défaut absente.");
    const created = await request.post(`/api/libraries/${libraryId}/books`, {
      data: {
        title: "La Peste",
        author: "Albert Camus",
        description: "Ancienne description.",
      },
    });
    expect(created.status()).toBe(201);

    let uploadedType = "";
    await page.route("**/api/assistant/vision", async (route) => {
      const routeRequest = route.request();
      if (routeRequest.method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ available: true }),
        });
        return;
      }
      uploadedType = routeRequest.headers()["content-type"] ?? "";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ text: "Description lue sur la photo." }),
      });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "La Peste" })).toBeVisible();
    await page
      .getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" })
      .click();
    const panel = page.getByRole("dialog", { name: "La Peste" });
    await panel.getByRole("button", { name: "Modifier" }).click();
    const dialog = page.getByRole("dialog", { name: "Modifier le livre" });
    const description = dialog.getByLabel("Description", { exact: true });
    await expect(description).toHaveValue("Ancienne description.");

    await dialog.getByLabel("Choisir une photo").setInputFiles({
      name: "description.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });

    await expect(description).toHaveValue("Description lue sur la photo.");
    expect(uploadedType).toBe("image/jpeg");
    await expect(
      dialog.getByRole("button", { name: "Rétablir la description précédente" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog).toBeHidden();
    await expect(panel.getByText("Description lue sur la photo.")).toBeVisible();

    await page.reload();
    await page
      .getByRole("button", { name: "Ouvrir la fiche de La Peste, de Albert Camus" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "La Peste" }).getByText("Description lue sur la photo."),
    ).toBeVisible();
  });
});
