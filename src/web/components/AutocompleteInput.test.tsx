// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AutocompleteInput } from "./AutocompleteInput.js";

afterEach(cleanup);

function Harness({
  suggestions,
  showAllOnFocus = false,
  dataAutofocus,
  onBlur,
}: {
  readonly suggestions: readonly string[];
  readonly showAllOnFocus?: boolean;
  readonly dataAutofocus?: boolean;
  readonly onBlur?: () => void;
}) {
  const [value, setValue] = useState("");
  return (
    <div>
      <label htmlFor="champ">Champ</label>
      <AutocompleteInput
        id="champ"
        name="champ"
        value={value}
        onChange={setValue}
        suggestions={suggestions}
        showAllOnFocus={showAllOnFocus}
        dataAutofocus={dataAutofocus}
        onBlur={onBlur}
      />
      <button type="button">Après</button>
    </div>
  );
}

describe("AutocompleteInput", () => {
  it("filtre les suggestions et en choisit une au clavier", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["Albert Camus", "Astérix", "Dune"]} />);
    const input = screen.getByRole("combobox", { name: "Champ" });
    await user.type(input, "a");
    expect(screen.getByRole("option", { name: "Albert Camus" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Dune" })).not.toBeInTheDocument();

    await user.keyboard("{ArrowUp}");
    await user.keyboard("{Enter}");
    expect(input).toHaveValue("Astérix");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("parcourt les suggestions vers le bas, les ferme avec Échap et rappelle onBlur", async () => {
    const user = userEvent.setup();
    const onBlur = vi.fn();
    render(<Harness suggestions={["Albert Camus", "Astérix"]} onBlur={onBlur} />);
    const input = screen.getByRole("combobox", { name: "Champ" });
    await user.type(input, "a");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { name: "Albert Camus" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Après" }));
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("affiche toutes les suggestions au focus quand demandé", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["Dune", "La Peste"]} showAllOnFocus />);
    await user.click(screen.getByRole("combobox", { name: "Champ" }));
    expect(screen.getByRole("option", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "La Peste" })).toBeInTheDocument();
  });

  it("ne dévoile aucune liste sans suggestion correspondante", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["Dune"]} />);
    const input = screen.getByRole("combobox", { name: "Champ" });
    await user.type(input, "x");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("n'expose data-autofocus que lorsqu'il est activé", () => {
    const { rerender } = render(<Harness suggestions={[]} dataAutofocus={false} />);
    const input = screen.getByRole("combobox", { name: "Champ" });
    expect(input).not.toHaveAttribute("data-autofocus");

    rerender(<Harness suggestions={[]} dataAutofocus />);
    expect(input).toHaveAttribute("data-autofocus", "true");
  });
});
