import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const E2E_BASE_URL = "http://127.0.0.1:3100";
export const E2E_PASSWORD = "mot-de-passe-e2e";

export interface E2eAccount {
  readonly email: string;
  readonly password: string;
  readonly cookieValue: string;
}

function sessionCookieValue(setCookie: string | undefined): string {
  const value = /mediatech_session=([^;]+)/.exec(setCookie ?? "")?.[1];
  if (!value) throw new Error("Cookie de session absent de la réponse d'inscription.");
  return value;
}

/** Crée un compte par l'API : le contexte `request` conserve ensuite le cookie de session. */
export async function createAccount(
  request: APIRequestContext,
  displayName = "Compte E2E",
): Promise<E2eAccount> {
  const email = `e2e-${randomUUID()}@exemple.test`;
  const response = await request.post("/api/auth/register", {
    data: { displayName, email, password: E2E_PASSWORD },
  });
  expect(response.status()).toBe(201);
  return {
    email,
    password: E2E_PASSWORD,
    cookieValue: sessionCookieValue(response.headers()["set-cookie"]),
  };
}

/** Reporte le cookie de session du compte dans le navigateur Playwright. */
export async function attachSession(page: Page, account: E2eAccount): Promise<void> {
  await page.context().addCookies([
    { name: "mediatech_session", value: account.cookieValue, url: E2E_BASE_URL },
  ]);
}

export interface UiAccount {
  readonly email: string;
  readonly password: string;
}

/** Inscrit un compte par l'interface et attend l'arrivée dans sa bibliothèque par défaut. */
export async function registerViaUi(page: Page, displayName = "Compte E2E"): Promise<UiAccount> {
  const email = `e2e-${randomUUID()}@exemple.test`;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Créer un compte" })).toBeVisible();
  await page.getByLabel("Nom affiché", { exact: true }).fill(displayName);
  await page.getByLabel("Adresse e-mail", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(E2E_PASSWORD);
  await page.getByLabel("Confirmer le mot de passe", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mon carnet" })).toBeVisible();
  return { email, password: E2E_PASSWORD };
}
