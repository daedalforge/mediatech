// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IsbnScanOptions, IsbnScanSession } from "../isbn-scan.js";
import { ScanIsbnDialog } from "./ScanIsbnDialog.js";

afterEach(cleanup);

interface FakeScanner {
  readonly startScan: ReturnType<typeof vi.fn<(options: IsbnScanOptions) => Promise<IsbnScanSession>>>;
  readonly stop: ReturnType<typeof vi.fn>;
  options: IsbnScanOptions | null;
}

function fakeScanner(): FakeScanner {
  const stop = vi.fn();
  const scanner: FakeScanner = {
    options: null,
    stop,
    startScan: vi.fn<(options: IsbnScanOptions) => Promise<IsbnScanSession>>(async (options) => {
      scanner.options = options;
      return { stop };
    }),
  };
  return scanner;
}

function renderScanner(
  scanner: FakeScanner,
  onClose = vi.fn(),
  onDetected = vi.fn(),
) {
  const view = render(
    <ScanIsbnDialog
      open
      onClose={onClose}
      onDetected={onDetected}
      startScan={scanner.startScan}
    />,
  );
  return { ...view, onClose, onDetected };
}

describe("ScanIsbnDialog", () => {
  it("demande la caméra arrière et transmet l'ISBN détecté", async () => {
    const scanner = fakeScanner();
    const { onDetected } = renderScanner(scanner);
    await waitFor(() => expect(scanner.startScan).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Placez le code-barres/)).toBeInTheDocument();
    expect(scanner.options?.video).toBeInstanceOf(HTMLVideoElement);

    scanner.options?.onDetected("9782070368228");

    expect(onDetected).toHaveBeenCalledWith("9782070368228");
    expect(await screen.findByText("ISBN reconnu.")).toBeInTheDocument();
  });

  it("arrête la caméra à la fermeture et reste propre en cas de fermeture pendant le démarrage", async () => {
    const scanner = fakeScanner();
    const { rerender, onClose } = renderScanner(scanner);
    await waitFor(() => expect(scanner.startScan).toHaveBeenCalledTimes(1));
    expect(scanner.stop).not.toHaveBeenCalled();

    rerender(
      <ScanIsbnDialog
        open={false}
        onClose={onClose}
        onDetected={vi.fn()}
        startScan={scanner.startScan}
      />,
    );
    expect(scanner.stop).toHaveBeenCalledTimes(1);
  });

  it("ferme la caméra si le démarrage se termine après la fermeture du dialogue", async () => {
    const deferred: { resolve?: (session: IsbnScanSession) => void } = {};
    const stop = vi.fn();
    const startScan = vi.fn<(options: IsbnScanOptions) => Promise<IsbnScanSession>>(
      () => new Promise<IsbnScanSession>((resolve) => {
        deferred.resolve = resolve;
      }),
    );
    const onClose = vi.fn();
    const view = render(
      <ScanIsbnDialog open onClose={onClose} onDetected={vi.fn()} startScan={startScan} />,
    );
    await waitFor(() => expect(startScan).toHaveBeenCalledTimes(1));

    view.rerender(
      <ScanIsbnDialog
        open={false}
        onClose={onClose}
        onDetected={vi.fn()}
        startScan={startScan}
      />,
    );
    deferred.resolve?.({ stop });

    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  });

  it("affiche une erreur de caméra refusée et propose la saisie manuelle", async () => {
    const startScan = vi.fn<(options: IsbnScanOptions) => Promise<IsbnScanSession>>(
      async () => {
        throw new DOMException("refus", "NotAllowedError");
      },
    );
    render(
      <ScanIsbnDialog open onClose={vi.fn()} onDetected={vi.fn()} startScan={startScan} />,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("L’accès à la caméra a été refusé");
    expect(screen.getByLabelText("Ou saisissez l’ISBN")).toHaveFocus();
  });

  it("valide l'ISBN saisi à la main et rejette une clé incorrecte", async () => {
    const user = userEvent.setup();
    const scanner = fakeScanner();
    const { onDetected } = renderScanner(scanner);
    await waitFor(() => expect(scanner.startScan).toHaveBeenCalledTimes(1));
    const input = screen.getByLabelText("Ou saisissez l’ISBN");

    await user.type(input, "9782070368229");
    await user.click(screen.getByRole("button", { name: "Utiliser cet ISBN" }));
    expect(await screen.findByText(/pas valide/)).toBeInTheDocument();
    expect(onDetected).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, "2-07-036822-x");
    await user.click(screen.getByRole("button", { name: "Utiliser cet ISBN" }));
    expect(onDetected).toHaveBeenCalledWith("207036822X");
    expect(await screen.findByText("ISBN reconnu.")).toBeInTheDocument();
  });

  it("permet d'annuler le scan", async () => {
    const user = userEvent.setup();
    const scanner = fakeScanner();
    const { onClose } = renderScanner(scanner);
    await waitFor(() => expect(scanner.startScan).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
