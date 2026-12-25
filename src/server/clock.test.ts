import { describe, expect, it } from "vitest";
import { todayISOInTimeZone } from "./clock.js";

describe("todayISOInTimeZone", () => {
  it("retourne la date du jour dans le fuseau demandé", () => {
    const instant = new Date("2026-12-25T10:15:00Z");
    expect(todayISOInTimeZone("Europe/Paris", instant)).toBe("2026-12-25");
    expect(todayISOInTimeZone("America/New_York", instant)).toBe("2026-12-25");
  });

  it("bascule de jour selon le fuseau", () => {
    const instant = new Date("2026-12-25T23:30:00Z");
    expect(todayISOInTimeZone("UTC", instant)).toBe("2026-12-25");
    expect(todayISOInTimeZone("Europe/Paris", instant)).toBe("2026-12-26");
  });

  it("refuse un fuseau invalide", () => {
    expect(() => todayISOInTimeZone("Mars/Olympus")).toThrow();
  });
});
