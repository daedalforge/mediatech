// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LibraryMembersResponse, LibrarySummary } from "../../shared/api.js";
import type { LibraryApi } from "../api.js";
import { MembersDialog } from "./MembersDialog.js";

afterEach(cleanup);

const LIBRARIES: readonly LibrarySummary[] = [
  {
    id: "l1",
    ownerId: "u1",
    name: "Club de lecture",
    createdAt: "2026-12-26T10:00:00.000Z",
    role: "owner",
    ownerName: "Camille",
    isDefault: true,
  },
  {
    id: "l2",
    ownerId: "u1",
    name: "Mon carnet",
    createdAt: "2026-12-26T10:00:00.000Z",
    role: "owner",
    ownerName: "Camille",
    isDefault: false,
  },
];

const MEMBERS: Record<string, LibraryMembersResponse> = {
  l1: {
    members: [
      { userId: "u1", displayName: "Camille Martin", role: "owner", joinedAt: "2026-12-26" },
      { userId: "u2", displayName: "Alex Moreau", role: "member", joinedAt: "2026-12-26" },
    ],
    invitations: [
      {
        id: "i1",
        libraryId: "l1",
        email: "jean.dupont@exemple.fr",
        createdAt: "2026-12-26",
      },
    ],
  },
  l2: {
    members: [{ userId: "u1", displayName: "Camille Martin", role: "owner", joinedAt: "2026-12-26" }],
    invitations: [],
  },
};

function fakeApi(list: (libraryId: string) => Promise<LibraryMembersResponse>): LibraryApi {
  return { listLibraryMembers: vi.fn(list) } as unknown as LibraryApi;
}

describe("MembersDialog", () => {
  it("affiche les membres et invitations par bibliothèque et ouvre la gestion", async () => {
    const user = userEvent.setup();
    const onManage = vi.fn();
    const api = fakeApi(async (libraryId) => MEMBERS[libraryId]!);
    render(
      <MembersDialog
        open
        libraries={LIBRARIES}
        currentUserId="u1"
        api={api}
        sheet={false}
        onManageLibrary={onManage}
        onClose={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Membres et invitations" });
    expect(await within(dialog).findAllByText("Camille Martin")).toHaveLength(2);
    expect(within(dialog).getByText("Alex Moreau")).toBeInTheDocument();
    expect(within(dialog).getByText("jean.dupont@exemple.fr")).toBeInTheDocument();
    expect(within(dialog).getByText("Carnet privé")).toBeInTheDocument();
    expect(within(dialog).getByText("2 membres · 1 invitation en attente")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Gérer les membres de Club de lecture" }));
    expect(onManage).toHaveBeenCalledWith(LIBRARIES[0]);
  });

  it("propose de réessayer après une erreur de chargement", async () => {
    const user = userEvent.setup();
    const list = vi
      .fn()
      .mockRejectedValueOnce(new Error("Serveur indisponible."))
      .mockResolvedValue(MEMBERS.l1);
    const api = { listLibraryMembers: list } as unknown as LibraryApi;
    render(
      <MembersDialog
        open
        libraries={[LIBRARIES[0]!]}
        currentUserId="u1"
        api={api}
        sheet={false}
        onManageLibrary={() => undefined}
        onClose={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Membres et invitations" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Serveur indisponible.");
    await user.click(within(dialog).getByRole("button", { name: "Réessayer" }));
    expect(await within(dialog).findByText("Alex Moreau")).toBeInTheDocument();
  });
});
