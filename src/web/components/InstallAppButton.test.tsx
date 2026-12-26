// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstallPromptEvent } from "../pwa.js";
import { InstallAppButton } from "./InstallAppButton.js";

afterEach(cleanup);

function promptEvent(
  outcome: "accepted" | "dismissed" = "accepted",
  fail = false,
): InstallPromptEvent & { prompt: ReturnType<typeof vi.fn> } {
  return {
    prompt: vi.fn(async () => {
      if (fail) throw new Error("invite indisponible");
    }),
    userChoice: Promise.resolve({ outcome, platform: "web" }),
  } as unknown as InstallPromptEvent & { prompt: ReturnType<typeof vi.fn> };
}

describe("InstallAppButton", () => {
  it("affiche les consignes d'installation quand l'invite native est absente", async () => {
    const user = userEvent.setup();
    render(<InstallAppButton promptEvent={null} installed={false} onPromptConsumed={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Installer l’application" }));

    const dialog = screen.getByRole("dialog", { name: "Installer Mediatech" });
    expect(within(dialog).getByText("iPhone et iPad")).toBeInTheDocument();
    expect(within(dialog).getByText("Android")).toBeInTheDocument();
    expect(within(dialog).getByText(/Sur l’écran d’accueil/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Installer l’application/)).toBeInTheDocument();

    await user.click(within(dialog).getAllByRole("button", { name: "Fermer" })[1]!);
    expect(
      screen.queryByRole("dialog", { name: "Installer Mediatech" }),
    ).not.toBeInTheDocument();
  });

  it("utilise l'invite native puis signale sa consommation", async () => {
    const user = userEvent.setup();
    const event = promptEvent();
    const onPromptConsumed = vi.fn();
    render(
      <InstallAppButton
        promptEvent={event}
        installed={false}
        onPromptConsumed={onPromptConsumed}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Installer l’application" }));

    await waitFor(() => expect(event.prompt).toHaveBeenCalledTimes(1));
    expect(onPromptConsumed).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("dialog", { name: "Installer Mediatech" }),
    ).not.toBeInTheDocument();
  });

  it("se ferme par la croix et par Échap", async () => {
    const user = userEvent.setup();
    render(<InstallAppButton promptEvent={null} installed={false} onPromptConsumed={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Installer l’application" }));
    let dialog = screen.getByRole("dialog", { name: "Installer Mediatech" });
    await user.click(within(dialog).getAllByRole("button", { name: "Fermer" })[0]!);
    expect(screen.queryByRole("dialog", { name: "Installer Mediatech" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Installer l’application" }));
    dialog = screen.getByRole("dialog", { name: "Installer Mediatech" });
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog", { name: "Installer Mediatech" })).not.toBeInTheDocument();
  });

  it("retombe sur les consignes si l'invite native échoue", async () => {
    const user = userEvent.setup();
    const event = promptEvent("dismissed", true);
    const onPromptConsumed = vi.fn();
    render(
      <InstallAppButton
        promptEvent={event}
        installed={false}
        onPromptConsumed={onPromptConsumed}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Installer l’application" }));

    expect(
      await screen.findByRole("dialog", { name: "Installer Mediatech" }),
    ).toBeInTheDocument();
    expect(onPromptConsumed).toHaveBeenCalledTimes(1);
  });

  it("disparaît quand l'application est installée ou lancée en mode autonome", () => {
    const view = render(
      <InstallAppButton promptEvent={null} installed onPromptConsumed={vi.fn()} />,
    );
    expect(
      screen.queryByRole("button", { name: "Installer l’application" }),
    ).not.toBeInTheDocument();
    view.unmount();

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    render(
      <InstallAppButton promptEvent={null} installed={false} onPromptConsumed={vi.fn()} />,
    );
    expect(
      screen.queryByRole("button", { name: "Installer l’application" }),
    ).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
