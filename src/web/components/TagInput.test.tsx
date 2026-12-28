// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { TagInput } from "./TagInput.js";

afterEach(cleanup);

function Harness({
  suggestions,
  disabled = false,
}: {
  readonly suggestions: readonly string[];
  readonly disabled?: boolean;
}) {
  const [tags, setTags] = useState<readonly string[]>([]);
  return (
    <div>
      <label htmlFor="tags">Tags</label>
      <TagInput
        id="tags"
        name="tags"
        tags={tags}
        onChange={setTags}
        suggestions={suggestions}
        disabled={disabled}
      />
      <button type="button">Après</button>
    </div>
  );
}

function selectedTags(): string[] {
  return Array.from(document.querySelectorAll(".tag-chip .tag__text")).map(
    (element) => element.textContent ?? "",
  );
}

describe("TagInput", () => {
  it("propose tous les tags au focus, sélectionne un existant et crée un nouveau tag", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["classique", "science-fiction"]} />);
    const input = screen.getByRole("combobox", { name: "Tags" });
    await user.click(input);
    expect(screen.getByRole("option", { name: "classique" })).toBeInTheDocument();

    await user.type(input, "sci");
    await user.click(screen.getByRole("option", { name: "science-fiction" }));
    expect(selectedTags()).toEqual(["science-fiction"]);

    await user.type(input, "polar");
    expect(screen.getByRole("option", { name: "Ajouter « polar »" })).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(selectedTags()).toEqual(["science-fiction", "polar"]);
    expect(input).toHaveValue("");
  });

  it("sépare les tags par des virgules et retire le dernier avec Retour arrière", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["classique"]} />);
    const input = screen.getByRole("combobox", { name: "Tags" });
    await user.type(input, "classique, Polar,");
    expect(selectedTags()).toEqual(["classique", "polar"]);
    expect(input).toHaveValue("");
    await user.keyboard("{Backspace}");
    expect(selectedTags()).toEqual(["classique"]);
  });

  it("retire un tag par son bouton et valide la saisie au blur", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={[]} />);
    const input = screen.getByRole("combobox", { name: "Tags" });
    await user.type(input, "polar");
    await user.click(screen.getByRole("button", { name: "Après" }));
    expect(selectedTags()).toEqual(["polar"]);
    await user.click(screen.getByRole("button", { name: "Retirer le tag polar" }));
    expect(selectedTags()).toEqual([]);
  });

  it("ferme les suggestions avec Échap et ignore la saisie quand désactivé", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["classique"]} disabled />);
    const input = screen.getByRole("combobox", { name: "Tags" });
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute("aria-expanded", "false");
    await user.type(input, "x").catch(() => undefined);
    expect(selectedTags()).toEqual([]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("ferme la liste avec Échap sans sélectionner", async () => {
    const user = userEvent.setup();
    render(<Harness suggestions={["classique"]} />);
    const input = screen.getByRole("combobox", { name: "Tags" });
    await user.click(input);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
