// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Drawer } from "./Drawer.js";

function Harness({ otherDialog = false }: { readonly otherDialog?: boolean }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Ouvrir
      </button>
      <button type="button" data-drawer-trigger onClick={() => setOpen(true)}>
        Basculer
      </button>
      <button type="button">Extérieur</button>
      {otherDialog ? <dialog open>Autre dialogue</dialog> : null}
      <Drawer
        open={open}
        className="panel"
        labelledBy="drawer-title"
        focusKey={open ? "contenu" : null}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
      >
        <h2 id="drawer-title" tabIndex={-1} data-autofocus>
          Contenu
        </h2>
        <button type="button" onClick={() => setOpen(false)}>
          Fermer
        </button>
      </Drawer>
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Drawer", () => {
  it("s’ouvre sans dialogue modal, ignore les déclencheurs et se ferme au clic extérieur", async () => {
    const user = userEvent.setup();
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: "Ouvrir" }));
    const drawer = screen.getByRole("dialog", { name: "Contenu" });
    expect(drawer).toBeVisible();
    expect(screen.getByRole("heading", { name: "Contenu" })).toHaveFocus();
    expect(showModal).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Basculer" }));
    expect(drawer).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Extérieur" }));
    expect(screen.queryByRole("dialog", { name: "Contenu" })).not.toBeInTheDocument();
  });

  it("se ferme avec le bouton ou Échap et rend le focus au déclencheur", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: "Ouvrir" }));
    await user.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog", { name: "Contenu" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ouvrir" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Ouvrir" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Contenu" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ouvrir" })).toHaveFocus();
  });

  it("laisse Échap et cancel à un autre dialogue ouvert", async () => {
    const user = userEvent.setup();
    render(<Harness otherDialog />);
    await user.click(screen.getByRole("button", { name: "Ouvrir" }));
    const drawer = screen.getByRole("dialog", { name: "Contenu" });

    await user.keyboard("{Escape}");
    expect(drawer).toBeVisible();

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(drawer, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(drawer).toBeVisible();
  });
});
