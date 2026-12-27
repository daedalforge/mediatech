// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LoanView } from "../../domain/types.js";
import { LoanDialog } from "./LoanDialog.js";

afterEach(cleanup);

const LOAN: LoanView = {
  id: "loan-1",
  bookId: "b1",
  direction: "lent",
  counterparty: "Marie",
  loanedOn: "2026-12-01",
  dueOn: "2027-01-10",
  returnedOn: null,
  state: "active",
};

type DialogProps = Parameters<typeof LoanDialog>[0];

function renderDialog(overrides: Partial<DialogProps> = {}) {
  const onClose = vi.fn();
  const onSubmit = vi.fn(async () => {});
  render(
    <LoanDialog
      open
      bookTitle="Dune"
      loan={null}
      today="2026-12-25"
      suggestions={["Marie", "Paul"]}
      onClose={onClose}
      onSubmit={onSubmit}
      {...overrides}
    />,
  );
  return { onClose, onSubmit };
}

describe("LoanDialog", () => {
  it("propose des valeurs par défaut et suggère les personnes connues", () => {
    renderDialog();
    expect(screen.getByRole("dialog", { name: "Enregistrer un prêt" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Prêté à quelqu’un" })).toBeChecked();
    expect(screen.getByLabelText("Prêté à")).toHaveValue("");
    expect(screen.getByLabelText("Date du prêt")).toHaveValue("2026-12-25");
    expect(screen.getByLabelText("Retour prévu le")).toHaveValue("");
    expect(screen.getByText(/La personne n’a pas besoin de compte/)).toBeInTheDocument();
    expect(document.querySelectorAll("datalist option")).toHaveLength(2);
  });

  it("valide le nom et les dates avant d'enregistrer", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderDialog();
    const submit = screen.getByRole("button", { name: "Enregistrer le prêt" });

    await user.click(submit);
    expect(screen.getByRole("alert")).toHaveTextContent("Indiquez le nom de la personne.");
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Prêté à"), "  Marie  ");
    fireEvent.change(screen.getByLabelText("Date du prêt"), { target: { value: "" } });
    await user.click(submit);
    expect(screen.getByRole("alert")).toHaveTextContent("La date du prêt est obligatoire.");

    fireEvent.change(screen.getByLabelText("Date du prêt"), {
      target: { value: "2026-12-10" },
    });
    fireEvent.change(screen.getByLabelText("Retour prévu le"), {
      target: { value: "2026-12-09" },
    });
    await user.click(submit);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "La date de retour prévue ne peut pas précéder la date du prêt.",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("enregistre un prêt avec les valeurs saisies puis se ferme", async () => {
    const user = userEvent.setup();
    const { onSubmit, onClose } = renderDialog();
    await user.type(screen.getByLabelText("Prêté à"), "  Marie  ");
    fireEvent.change(screen.getByLabelText("Retour prévu le"), {
      target: { value: "2027-01-10" },
    });
    await user.click(screen.getByRole("button", { name: "Enregistrer le prêt" }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        direction: "lent",
        counterparty: "Marie",
        loanedOn: "2026-12-25",
        dueOn: "2027-01-10",
      }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("préremplit et modifie un prêt en changeant de sens", async () => {
    const user = userEvent.setup();
    const { onSubmit, onClose } = renderDialog({ loan: LOAN });
    expect(screen.getByRole("dialog", { name: "Modifier le prêt" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Prêté à quelqu’un" })).toBeChecked();
    expect(screen.getByLabelText("Prêté à")).toHaveValue("Marie");
    expect(screen.getByLabelText("Date du prêt")).toHaveValue("2026-12-01");
    expect(screen.getByLabelText("Retour prévu le")).toHaveValue("2027-01-10");

    await user.click(screen.getByRole("radio", { name: "Emprunté à quelqu’un" }));
    const name = screen.getByLabelText("Emprunté à");
    await user.clear(name);
    await user.type(name, "Paul");
    fireEvent.change(screen.getByLabelText("Retour prévu le"), { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Enregistrer les modifications" }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        direction: "borrowed",
        counterparty: "Paul",
        loanedOn: "2026-12-01",
        dueOn: null,
      }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("affiche l'erreur du serveur sans fermer le dialogue", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog({
      onSubmit: vi.fn(async () => {
        throw new Error("Panne du serveur.");
      }),
    });
    await user.type(screen.getByLabelText("Prêté à"), "Marie");
    await user.click(screen.getByRole("button", { name: "Enregistrer le prêt" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Panne du serveur.");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("se referme par Annuler ou par la croix", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await user.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
