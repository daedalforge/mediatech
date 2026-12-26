// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { User } from "../../domain/types.js";
import { AuthScreen } from "./AuthScreen.js";

afterEach(cleanup);

const USER: User = {
  id: "u1",
  displayName: "Albert Camus",
  email: "albert@exemple.fr",
  createdAt: "2026-12-26T10:00:00.000Z",
};

function setup() {
  const login = vi.fn(async (): Promise<User> => USER);
  const register = vi.fn(async (): Promise<User> => USER);
  const onAuthenticated = vi.fn();
  render(<AuthScreen api={{ login, register }} onAuthenticated={onAuthenticated} />);
  return { login, register, onAuthenticated };
}

describe("AuthScreen", () => {
  it("affiche la connexion par défaut et place le focus sur l'email", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Se connecter" })).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus();
    expect(screen.queryByLabelText("Nom affiché")).not.toBeInTheDocument();
  });

  it("valide les champs obligatoires avant d'appeler l'API", async () => {
    const user = userEvent.setup();
    const { login, onAuthenticated } = setup();
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(screen.getByText("L'adresse e-mail est obligatoire.")).toBeInTheDocument();
    expect(screen.getByText("Le mot de passe est obligatoire.")).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus();
    expect(login).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("connecte l'utilisateur avec ses identifiants", async () => {
    const user = userEvent.setup();
    const { login, onAuthenticated } = setup();
    await user.type(screen.getByLabelText("Adresse e-mail"), " albert@exemple.fr ");
    await user.type(screen.getByLabelText("Mot de passe"), "mot-de-passe-solide");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        email: "albert@exemple.fr",
        password: "mot-de-passe-solide",
      });
    });
    expect(onAuthenticated).toHaveBeenCalledWith(USER);
  });

  it("affiche l'erreur renvoyée par le serveur et efface le message à la saisie", async () => {
    const user = userEvent.setup();
    const login = vi.fn(async () => {
      throw new Error("Email ou mot de passe incorrect.");
    });
    const register = vi.fn(async (): Promise<User> => USER);
    render(<AuthScreen api={{ login, register }} onAuthenticated={vi.fn()} />);
    await user.type(screen.getByLabelText("Adresse e-mail"), "albert@exemple.fr");
    await user.type(screen.getByLabelText("Mot de passe"), "mauvais");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email ou mot de passe incorrect.");

    await user.type(screen.getByLabelText("Mot de passe"), "!");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("crée un compte avec confirmation du mot de passe", async () => {
    const user = userEvent.setup();
    const { register, login, onAuthenticated } = setup();
    await user.click(screen.getByRole("button", { name: "Créer un compte" }));
    expect(screen.getByRole("heading", { level: 1, name: "Créer un compte" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nom affiché")).toHaveFocus();
    expect(screen.getByLabelText("Mot de passe")).toHaveAttribute("autocomplete", "new-password");

    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(screen.getByText("Le nom est obligatoire.")).toBeInTheDocument();
    expect(screen.getByText("Le mot de passe doit contenir au moins 8 caractères.")).toBeInTheDocument();
    expect(screen.getByText("Confirmez le mot de passe.")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Nom affiché"), "Albert Camus");
    await user.type(screen.getByLabelText("Adresse e-mail"), "albert@exemple.fr");
    await user.type(screen.getByLabelText("Mot de passe"), "mot-de-passe-solide");
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "autre-chose");
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(screen.getByText("Les deux mots de passe ne correspondent pas.")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Confirmer le mot de passe"));
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "mot-de-passe-solide");
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    await waitFor(() => {
      expect(register).toHaveBeenCalledWith({
        displayName: "Albert Camus",
        email: "albert@exemple.fr",
        password: "mot-de-passe-solide",
      });
    });
    expect(login).not.toHaveBeenCalled();
    expect(onAuthenticated).toHaveBeenCalledWith(USER);
  });

  it("revient à la connexion en effaçant le mot de passe et les erreurs", async () => {
    const user = userEvent.setup();
    render(<AuthScreen api={{ login: vi.fn(async (): Promise<User> => USER), register: vi.fn(async (): Promise<User> => USER) }} onAuthenticated={vi.fn()} />);
    await user.type(screen.getByLabelText("Adresse e-mail"), "albert@exemple.fr");
    await user.type(screen.getByLabelText("Mot de passe"), "mot-de-passe-solide");
    await user.click(screen.getByRole("button", { name: "Créer un compte" }));
    expect(screen.getByLabelText("Nom affiché")).toHaveValue("");
    expect(screen.getByLabelText("Adresse e-mail")).toHaveValue("albert@exemple.fr");
    expect(screen.getByLabelText("Mot de passe")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(screen.getByRole("heading", { level: 1, name: "Se connecter" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mot de passe")).toHaveValue("");
  });
});
