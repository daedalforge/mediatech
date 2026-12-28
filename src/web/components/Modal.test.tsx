// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal.js";

afterEach(cleanup);

function renderModal(dismissible: boolean, onClose = vi.fn()) {
  render(
    <Modal
      open
      className="dialog"
      labelledBy="test-heading"
      onClose={onClose}
      dismissible={dismissible}
    >
      <h2 id="test-heading">Dialogue de test</h2>
      <button type="button" onClick={onClose}>
        Fermer
      </button>
    </Modal>,
  );
  const dialog = screen.getByRole("dialog", { name: "Dialogue de test" });
  return { dialog, onClose };
}

describe("Modal", () => {
  it("ferme sur Échap ou le retour arrière quand il est écartable", () => {
    const { dialog, onClose } = renderModal(true);
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("reste ouvert sur Échap ou le retour arrière quand la saisie est verrouillée", () => {
    const { dialog, onClose } = renderModal(false);
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });
});
