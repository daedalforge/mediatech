import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./passwords.js";

describe("hashPassword / verifyPassword", () => {
  it("produit un hash scrypt autoportant et vérifie le bon mot de passe", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(hash).not.toContain("correct horse");
    await expect(verifyPassword("correct horse battery staple", hash)).resolves.toBe(true);
  });

  it("utilise un sel différent à chaque hash", async () => {
    const [first, second] = await Promise.all([
      hashPassword("même mot de passe"),
      hashPassword("même mot de passe"),
    ]);
    expect(first).not.toBe(second);
    await expect(verifyPassword("même mot de passe", first)).resolves.toBe(true);
    await expect(verifyPassword("même mot de passe", second)).resolves.toBe(true);
  });

  it("refuse un mauvais mot de passe, y compris avec des accents ou des espaces", async () => {
    const hash = await hashPassword("Été 2026 !");
    await expect(verifyPassword("Été 2026 !", hash)).resolves.toBe(true);
    await expect(verifyPassword("ete 2026 !", hash)).resolves.toBe(false);
    await expect(verifyPassword("Été 2026 ! ", hash)).resolves.toBe(false);
    await expect(verifyPassword("", hash)).resolves.toBe(false);
  });

  it("retourne false pour un encodage absent, corrompu ou aux paramètres invalides", async () => {
    const hash = await hashPassword("mot-de-passe");
    const parts = hash.split("$");
    const salt = parts[4] ?? "";
    const key = parts[5] ?? "";
    const invalid = [
      "",
      "plain-text",
      "bcrypt$1$2$3$4$5",
      `scrypt$32768$8$1$${salt}`,
      `scrypt$abc$8$1$${salt}$${key}`,
      `scrypt$1000$8$1$${salt}$${key}`,
      `scrypt$30000$8$1$${salt}$${key}`,
      `scrypt$32768$0$1$${salt}$${key}`,
      `scrypt$32768$8$17$${salt}$${key}`,
      `scrypt$32768$8$1$court$${key}`,
      `scrypt$32768$8$1$${salt}$court`,
    ];
    for (const encoded of invalid) {
      await expect(verifyPassword("mot-de-passe", encoded)).resolves.toBe(false);
    }
  });
});
