// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App.js";

describe("App", () => {
  it("affiche le socle applicatif", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Mediatech" })).toBeInTheDocument();
  });
});
