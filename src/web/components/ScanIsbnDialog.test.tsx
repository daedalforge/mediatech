// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IsbnScanOptions, IsbnScanSession } from "../isbn-scan.js";
import { ScanIsbnDialog } from "./ScanIsbnDialog.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const IPHONE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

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

describe("ScanIsbnDialog sur iOS", () => {
  function useIphone(): void {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE_USER_AGENT);
  }

  function fileInput(container: HTMLElement): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("Champ photo attendu.");
    return input;
  }

  it("demande une photo native au lieu d’ouvrir un flux caméra", async () => {
    useIphone();
    const scanner = fakeScanner();
    const readImage = vi.fn(async () => "9782070368228");
    const onDetected = vi.fn();
    const { container } = render(
      <ScanIsbnDialog
        open
        onClose={vi.fn()}
        onDetected={onDetected}
        startScan={scanner.startScan}
        readImage={readImage}
      />,
    );

    expect(
      await screen.findByLabelText("Prendre une photo du code-barres"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Aucune image n’est envoyée au serveur/)).toBeInTheDocument();
    expect(scanner.startScan).not.toHaveBeenCalled();
    const input = fileInput(container);
    expect(input).toHaveAttribute("accept", "image/*");
    expect(input).toHaveAttribute("capture", "environment");

    const file = new File([new Uint8Array([0xff, 0xd8])], "livre.jpg", { type: "image/jpeg" });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("9782070368228"));
    expect(readImage).toHaveBeenCalledWith(file);
    expect(await screen.findByText("ISBN reconnu.")).toBeInTheDocument();
  });

  it("signale une photo illisible, propose la saisie manuelle et permet de réessayer", async () => {
    useIphone();
    const readImage = vi
      .fn<(image: Blob) => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("9782070360420");
    const onDetected = vi.fn();
    const { container } = render(
      <ScanIsbnDialog
        open
        onClose={vi.fn()}
        onDetected={onDetected}
        readImage={readImage}
      />,
    );
    await screen.findByLabelText("Prendre une photo du code-barres");
    const input = fileInput(container);
    const file = new File(["photo"], "illisible.jpg", { type: "image/jpeg" });

    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Aucun code-barres lisible");
    expect(screen.getByLabelText("Ou saisissez l’ISBN")).toHaveFocus();
    expect(onDetected).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("9782070360420"));
  });

  it("affiche une erreur si la lecture de la photo échoue", async () => {
    useIphone();
    const readImage = vi.fn(async () => {
      throw new Error("photo invalide");
    });
    const { container } = render(
      <ScanIsbnDialog open onClose={vi.fn()} onDetected={vi.fn()} readImage={readImage} />,
    );
    await screen.findByLabelText("Prendre une photo du code-barres");
    fireEvent.change(fileInput(container), {
      target: { files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Aucun code-barres lisible");
  });
});
