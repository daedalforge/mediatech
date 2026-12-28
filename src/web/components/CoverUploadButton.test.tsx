// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoverUploadButton } from "./CoverUploadButton.js";

afterEach(cleanup);

describe("CoverUploadButton", () => {
  it("transmet le fichier choisi et vide la sélection", async () => {
    const user = userEvent.setup();
    const onFile = vi.fn(async () => undefined);
    render(<CoverUploadButton label="Téléverser une couverture" onFile={onFile} />);
    const input = screen.getByLabelText("Téléverser une couverture");
    expect(input).not.toHaveAttribute("capture");
    const image = new File([new Uint8Array([1, 2, 3])], "couverture.png", {
      type: "image/png",
    });

    await user.upload(input, image);
    expect(onFile).toHaveBeenCalledWith(image);
    expect(input).toHaveValue("");
  });

  it("expose la caméra arrière quand demandé", () => {
    render(
      <CoverUploadButton
        label="Prendre une photo"
        capture="environment"
        icon="i-camera"
        onFile={() => undefined}
      />,
    );
    const input = screen.getByLabelText("Prendre une photo");
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("capture", "environment");
    expect(input).toHaveAttribute("accept", "image/jpeg,image/png,image/webp,image/gif");
  });

  it("montre le téléversement en cours et désactive l'entrée", () => {
    render(
      <CoverUploadButton label="Téléverser une couverture" busy onFile={() => undefined} />,
    );
    expect(screen.getByText("Téléversement…")).toBeInTheDocument();
    expect(screen.getByLabelText("Téléverser une couverture")).toBeDisabled();
  });
});
