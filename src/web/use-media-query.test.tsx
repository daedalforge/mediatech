// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOBILE_MEDIA_QUERY, useMediaQuery } from "./use-media-query.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Probe({ query }: { readonly query: string }) {
  const matches = useMediaQuery(query);
  return <p>{matches ? "oui" : "non"}</p>;
}

describe("useMediaQuery", () => {
  it("retourne false quand matchMedia est absent", () => {
    vi.stubGlobal("matchMedia", undefined);
    render(<Probe query={MOBILE_MEDIA_QUERY} />);
    expect(screen.getByText("non")).toBeInTheDocument();
  });

  it("suit les changements de media query", () => {
    let matches = true;
    let listener: () => void = () => {};
    const media = {
      get matches() {
        return matches;
      },
      addEventListener: vi.fn((_event: string, callback: () => void) => {
        listener = callback;
      }),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => media),
    );

    render(<Probe query={MOBILE_MEDIA_QUERY} />);
    expect(screen.getByText("oui")).toBeInTheDocument();
    expect(media.addEventListener).toHaveBeenCalledWith("change", expect.any(Function));

    matches = false;
    act(() => listener());
    expect(screen.getByText("non")).toBeInTheDocument();
    expect(media.removeEventListener).not.toHaveBeenCalled();

    cleanup();
    expect(media.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
  });
});
