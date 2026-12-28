// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MobileBottomNav } from "./MobileBottomNav.js";

afterEach(cleanup);

describe("MobileBottomNav", () => {
  it("présente les trois espaces et déclenche les actions", async () => {
    const user = userEvent.setup();
    const onOpenCarnet = vi.fn();
    const onOpenAssistant = vi.fn();
    const onOpenSettings = vi.fn();
    render(
      <MobileBottomNav
        canOpenAssistant
        invitationsCount={1}
        onOpenCarnet={onOpenCarnet}
        onOpenAssistant={onOpenAssistant}
        onOpenSettings={onOpenSettings}
      />,
    );

    const carnet = screen.getByRole("button", { name: "Carnet" });
    expect(carnet).toHaveAttribute("aria-current", "page");
    await user.click(carnet);
    await user.click(screen.getByRole("button", { name: "Ouvrir le bibliothécaire" }));
    await user.click(screen.getByRole("button", { name: "Réglages, 1 invitation en attente" }));

    expect(onOpenCarnet).toHaveBeenCalledTimes(1);
    expect(onOpenAssistant).toHaveBeenCalledWith(
      screen.getByRole("button", { name: "Ouvrir le bibliothécaire" }),
    );
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("désactive le bibliothécaire sans bibliothèque et reste accessible aux réglages", () => {
    render(
      <MobileBottomNav
        canOpenAssistant={false}
        invitationsCount={0}
        onOpenCarnet={vi.fn()}
        onOpenAssistant={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Ouvrir le bibliothécaire" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Réglages" })).toBeEnabled();
  });
});
