// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { LoanView } from "../../domain/types.js";
import { LoanBadge } from "./LoanBadge.js";

afterEach(cleanup);

const BASE: LoanView = {
  id: "loan-1",
  bookId: "b1",
  direction: "lent",
  counterparty: "Marie",
  loanedOn: "2026-12-01",
  dueOn: "2027-01-10",
  returnedOn: null,
  state: "active",
};

describe("LoanBadge", () => {
  it("résume un prêt actif avec son échéance", () => {
    render(<LoanBadge loan={BASE} />);
    expect(screen.getByText(/Prêté à Marie · retour le/)).toBeInTheDocument();
  });

  it("affiche un emprunt en retard et masque l'échéance si demandé", () => {
    const { rerender } = render(
      <LoanBadge
        loan={{ ...BASE, direction: "borrowed", counterparty: "Paul", state: "overdue" }}
      />,
    );
    const overdue = screen.getByText(/En retard · Emprunté à Paul · à rendre le/);
    expect(overdue.closest(".loan-badge")).toHaveClass("is-overdue");

    rerender(
      <LoanBadge
        loan={{ ...BASE, direction: "borrowed", counterparty: "Paul", state: "overdue" }}
        showDue={false}
      />,
    );
    expect(screen.getByText("En retard · Emprunté à Paul")).toBeInTheDocument();
  });

  it("indique la date de retour d'un prêt rendu", () => {
    render(<LoanBadge loan={{ ...BASE, dueOn: null, returnedOn: "2026-12-20", state: "returned" }} />);
    const badge = screen.getByText(/Prêté à Marie · rendu le/);
    expect(badge.closest(".loan-badge")).toHaveClass("is-returned");
  });
});
