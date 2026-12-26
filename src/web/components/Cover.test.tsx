// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { Cover } from "./Cover.js";

afterEach(cleanup);

const base = { title: "Dune", author: "Frank Herbert", type: "novel" as const, cover: null };

describe("Cover", () => {
  it("affiche une couverture réelle quand elle existe", () => {
    const { container } = render(<Cover book={{ ...base, cover: "https://exemple.test/dune.jpg" }} variant="card" />);
    const image = container.querySelector("img.cover__img");
    expect(image).not.toBeNull();
    expect(image?.getAttribute("src")).toBe("https://exemple.test/dune.jpg");
  });

  it("retombe sur le monogramme si l'image échoue", () => {
    const { container } = render(<Cover book={{ ...base, cover: "https://exemple.test/dune.jpg" }} variant="card" />);
    const image = container.querySelector("img.cover__img");
    if (image) fireEvent.error(image);
    expect(container.querySelector("img.cover__img")).toBeNull();
    expect(container.textContent).toBe("D");
  });

  it("prévient le parent quand l'image échoue", () => {
    const onError = vi.fn();
    const { container } = render(
      <Cover book={{ ...base, cover: "https://exemple.test/dune.jpg" }} variant="card" onError={onError} />,
    );
    const image = container.querySelector("img.cover__img");
    if (image) fireEvent.error(image);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("génère une grande couverture de repli", () => {
    const { container } = render(<Cover book={base} variant="large" />);
    expect(container.querySelector(".cover--large")).not.toBeNull();
    expect(container.textContent).toContain("Roman");
    expect(container.textContent).toContain("Dune");
    expect(container.textContent).toContain("Frank Herbert");
  });
});
