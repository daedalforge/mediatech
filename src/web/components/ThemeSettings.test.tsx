// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeProvider } from "../theme-context.js";
import { themeStorageKey } from "../themes.js";
import { ThemeSettings } from "./ThemeSettings.js";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function renderThemeSettings(userId = "u1") {
  render(
    <ThemeProvider userId={userId}>
      <ThemeSettings />
    </ThemeProvider>,
  );
}

describe("ThemeSettings", () => {
  it("choisit un thème et mémorise le choix pour le compte", async () => {
    const user = userEvent.setup();
    renderThemeSettings();

    const carnet = screen.getByRole("button", { name: "Carnet Historique" });
    expect(carnet).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Clair Base claire" }));
    expect(screen.getByRole("button", { name: "Clair Base claire" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(document.documentElement.dataset.theme).toBe("clair");
    await waitFor(() =>
      expect(
        JSON.parse(window.localStorage.getItem(themeStorageKey("u1")) ?? "{}"),
      ).toMatchObject({ activeThemeId: "clair" }),
    );
  });

  it("crée un thème personnel, le sélectionne et le persiste", async () => {
    const user = userEvent.setup();
    renderThemeSettings();

    await user.click(screen.getByRole("button", { name: "Créer un thème" }));
    await user.type(screen.getByLabelText("Nom du thème"), "Veillée");
    await user.click(screen.getByRole("radio", { name: "Sombre" }));
    await user.selectOptions(screen.getByLabelText("Accent"), "baie");
    await user.click(screen.getByRole("button", { name: "Créer le thème" }));

    const custom = await screen.findByRole("button", { name: "Veillée Personnel" });
    expect(custom).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.theme).toBe("custom");
    expect(
      JSON.parse(window.localStorage.getItem(themeStorageKey("u1")) ?? "{}"),
    ).toMatchObject({
      customThemes: [
        { name: "Veillée", baseId: "sombre", accentId: "baie" },
      ],
    });
    expect(screen.queryByRole("button", { name: "Créer le thème" })).not.toBeInTheDocument();
  });

  it("refuse un nom vide, un doublon ou un nom de thème intégré", async () => {
    const user = userEvent.setup();
    renderThemeSettings();

    await user.click(screen.getByRole("button", { name: "Créer un thème" }));
    await user.click(screen.getByRole("button", { name: "Créer le thème" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Donnez un nom à votre thème.");

    await user.type(screen.getByLabelText("Nom du thème"), "Clair");
    await user.click(screen.getByRole("button", { name: "Créer le thème" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Ce nom est déjà utilisé");

    await user.clear(screen.getByLabelText("Nom du thème"));
    await user.type(screen.getByLabelText("Nom du thème"), "Lecture");
    await user.click(screen.getByRole("button", { name: "Créer le thème" }));
    await user.click(screen.getByRole("button", { name: "Créer un thème" }));
    await user.type(screen.getByLabelText("Nom du thème"), "lecture");
    await user.click(screen.getByRole("button", { name: "Créer le thème" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Ce nom est déjà utilisé");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
  });

  it("modifie puis supprime un thème personnel actif", async () => {
    const user = userEvent.setup();
    renderThemeSettings();

    await user.click(screen.getByRole("button", { name: "Créer un thème" }));
    await user.type(screen.getByLabelText("Nom du thème"), "Lecture");
    await user.click(screen.getByRole("button", { name: "Créer le thème" }));
    await user.click(screen.getByRole("button", { name: "Modifier le thème Lecture" }));
    const form = screen.getByRole("button", { name: "Enregistrer" }).closest("form");
    if (!form) throw new Error("Formulaire de thème attendu.");
    await user.clear(within(form).getByLabelText("Nom du thème"));
    await user.type(within(form).getByLabelText("Nom du thème"), "Lecture du soir");
    await user.click(within(form).getByRole("radio", { name: "Sombre" }));
    await user.click(within(form).getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByRole("button", { name: "Lecture du soir Personnel" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("button", { name: "Lecture Personnel" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Supprimer le thème Lecture du soir" }));
    expect(screen.queryByRole("button", { name: "Lecture du soir Personnel" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sombre Base sombre" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("désactive la création quand le compte a déjà vingt thèmes personnels", () => {
    const customThemes = Array.from({ length: 20 }, (_, index) => ({
      id: `custom-${index}`,
      name: `Thème ${index}`,
      baseId: "clair" as const,
      accentId: "encre" as const,
    }));
    window.localStorage.setItem(
      themeStorageKey("u1"),
      JSON.stringify({ activeThemeId: "carnet", customThemes }),
    );
    renderThemeSettings();
    expect(screen.getByRole("button", { name: "Créer un thème" })).toBeDisabled();
  });
});
