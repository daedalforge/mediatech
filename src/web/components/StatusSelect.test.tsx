// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReadingStatus } from "../../domain/types.js";
import { StatusSelect } from "./StatusSelect.js";

afterEach(cleanup);

interface HarnessProps {
  readonly initial?: ReadingStatus;
  readonly onChange?: (status: ReadingStatus) => Promise<void>;
}

function Harness({ initial = "to-read", onChange }: HarnessProps) {
  const [status, setStatus] = useState<ReadingStatus>(initial);
  return (
    <StatusSelect
      title="Dune"
      status={status}
      onChange={async (next) => {
        setStatus(next);
        await onChange?.(next);
      }}
    />
  );
}

describe("StatusSelect", () => {
  it("affiche les trois statuts et transmet le choix", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn(async () => {});
    render(<Harness onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "Statut de Dune" });
    expect(select).toHaveValue("to-read");
    expect(Array.from(select.querySelectorAll("option")).map((option) => option.textContent)).toEqual([
      "À lire",
      "En cours",
      "Lu",
    ]);

    await user.selectOptions(select, "reading");
    expect(onChange).toHaveBeenCalledWith("reading");
    expect(select).toHaveValue("reading");
  });

  it("montre le statut demandé et se désactive pendant l’enregistrement", async () => {
    const user = userEvent.setup();
    let resolve: (() => void) | undefined;
    const onChange = vi.fn(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        }),
    );
    render(<Harness onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "Statut de Dune" });

    await user.selectOptions(select, "reading");
    await waitFor(() => expect(select).toBeDisabled());
    expect(select).toHaveAttribute("aria-busy", "true");
    expect(select).toHaveValue("reading");
    fireEvent.change(select, { target: { value: "read" } });
    expect(onChange).toHaveBeenCalledTimes(1);

    resolve?.();
    await waitFor(() => expect(select).not.toBeDisabled());
    expect(select).toHaveValue("reading");
  });

  it("ignore un statut identique ou inconnu", () => {
    const onChange = vi.fn(async () => {});
    render(<Harness initial="read" onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "Statut de Dune" });

    fireEvent.change(select, { target: { value: "read" } });
    fireEvent.change(select, { target: { value: "bogus" } });
    expect(onChange).not.toHaveBeenCalled();
  });
});
