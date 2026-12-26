// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { isInstallPromptEvent, isStandaloneDisplayMode } from "./pwa.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pwa", () => {
  it("reconnaît uniquement un événement d'invite d'installation complet", () => {
    const event = new Event("beforeinstallprompt");
    expect(isInstallPromptEvent(event)).toBe(false);

    Object.defineProperty(event, "prompt", { value: async () => undefined });
    expect(isInstallPromptEvent(event)).toBe(false);

    Object.defineProperty(event, "userChoice", {
      value: Promise.resolve({ outcome: "accepted", platform: "web" }),
    });
    expect(isInstallPromptEvent(event)).toBe(true);
  });

  it("détecte le mode installé par le navigateur ou par iOS", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    expect(isStandaloneDisplayMode()).toBe(false);

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    expect(isStandaloneDisplayMode()).toBe(true);

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    Object.defineProperty(navigator, "standalone", {
      configurable: true,
      value: true,
    });
    expect(isStandaloneDisplayMode()).toBe(true);
    Reflect.deleteProperty(navigator, "standalone");
  });
});
