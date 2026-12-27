// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBook } from "../../domain/library.js";
import { BookCard } from "./BookCard.js";
import { TagList } from "./TagList.js";

afterEach(cleanup);

describe("TagList", () => {
  it("affiche tous les tags sans limite", () => {
    render(<TagList tags={["manga", "naruto", "action"]} />);

    expect(screen.getByRole("list", { name: "Tags" })).toBeInTheDocument();
    expect(screen.getByText("manga")).toBeInTheDocument();
    expect(screen.getByText("naruto")).toBeInTheDocument();
    expect(screen.getByText("action")).toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it("limite l'aperçu et résume le reste dans une pastille", () => {
    render(<TagList tags={["manga", "naruto", "action", "aventure", "shōnen"]} max={3} />);

    expect(screen.getByText("manga")).toBeInTheDocument();
    expect(screen.getByText("naruto")).toBeInTheDocument();
    expect(screen.getByText("action")).toBeInTheDocument();
    expect(screen.queryByText("aventure")).not.toBeInTheDocument();
    expect(screen.queryByText("shōnen")).not.toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.getByLabelText("2 autres tags")).toHaveAttribute(
      "title",
      "aventure, shōnen",
    );
  });

  it("retombe sur une pastille unique quand la limite est nulle", () => {
    render(<TagList tags={["manga", "naruto"]} max={0} />);

    expect(screen.queryByText("manga")).not.toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
  });

  it("ne rend rien sans tag", () => {
    const { container } = render(<TagList tags={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("BookCard — aperçu des tags", () => {
  it("masque les tags au-delà de trois et garde la carte contenue", () => {
    const book = createBook(
      {
        id: "b1",
        libraryId: "l1",
        title: "Naruto 01",
        author: "Masashi Kishimoto",
        tags: [
          "manga",
          "naruto",
          "action",
          "aventure",
          "un-tag-particulièrement-long-qui-ne-doit-pas-déborder",
        ],
      },
      "2026-12-27",
    );
    render(
      <ul>
        <BookCard
          book={book}
          locationLabel={null}
          loan={null}
          onOpen={vi.fn()}
          onStatusChange={vi.fn(async () => undefined)}
        />
      </ul>,
    );

    expect(screen.getByRole("list", { name: "Tags" })).toBeInTheDocument();
    expect(screen.getByText("manga")).toBeInTheDocument();
    expect(screen.getByText("naruto")).toBeInTheDocument();
    expect(screen.getByText("action")).toBeInTheDocument();
    expect(
      screen.queryByText("un-tag-particulièrement-long-qui-ne-doit-pas-déborder"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
  });
});
