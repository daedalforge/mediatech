import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { attachSession, createAccount } from "./helpers.js";

interface WebManifest {
  readonly display: string;
  readonly start_url: string;
  readonly scope: string;
  readonly icons: readonly {
    readonly src: string;
    readonly sizes: string;
    readonly type: string;
    readonly purpose?: string;
  }[];
}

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

test("le manifeste, les icônes et le service worker permettront l'installation", async ({ page, request }) => {
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  const manifest = (await manifestResponse.json()) as WebManifest;
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(
    manifest.icons.map((icon) => [icon.sizes, icon.purpose ?? "any"]),
  ).toEqual([
    ["192x192", "any"],
    ["512x512", "any"],
    ["512x512", "maskable"],
  ]);
  for (const icon of manifest.icons) {
    const iconResponse = await request.get(icon.src);
    expect(iconResponse.ok()).toBe(true);
    expect(iconResponse.headers()["content-type"]).toContain("image/png");
  }
  const appleIcon = await request.get("/icons/apple-touch-icon.png");
  expect(appleIcon.ok()).toBe(true);

  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#F6F5F1",
  );
  await expect
    .poll(async () =>
      page.evaluate(
        "navigator.serviceWorker.ready.then((registration) => registration.active && registration.active.state)",
      ),
    )
    .toBe("activated");

  const cachedPaths = (await page.evaluate(
    `(async () => {
      const keys = await caches.keys();
      const shell = keys.find((key) => key.startsWith("mediatech-shell-"));
      if (!shell) return [];
      const cache = await caches.open(shell);
      return (await cache.keys()).map((request) => new URL(request.url).pathname);
    })()`,
  )) as string[];
  expect(cachedPaths).toContain("/");
  expect(cachedPaths.some((path) => path.startsWith("/assets/"))).toBe(true);
});

test("le carnet reste disponible hors ligne grâce au service worker", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(`(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
          once: true,
        });
      });
    }
  })()`);

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });

  await expect(page.getByText("Mediatech", { exact: true }).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Connexion impossible" }),
  ).toBeVisible();
});

test("propose l'installation de l'application avec les consignes iOS et Android", async ({ page, request }) => {
  await page.addInitScript(`(() => {
    const originalAdd = window.addEventListener.bind(window);
    window.addEventListener = (type, listener, options) => {
      if (type === "beforeinstallprompt") return;
      originalAdd(type, listener, options);
    };
  })();`);
  const account = await createAccount(request);
  await attachSession(page, account);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();

  await page.getByRole("button", { name: /^Réglages/ }).click();
  await page.getByRole("tab", { name: "Apparence" }).click();
  await page.getByRole("button", { name: "Installer l’application" }).click();

  const dialog = page.getByRole("dialog", { name: "Installer Mediatech" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("iPhone et iPad")).toBeVisible();
  await expect(dialog.getByText("Android")).toBeVisible();
});
