import type { LibrarySummary } from "../shared/api.js";

/**
 * Nom visible d'une bibliothèque : le propriétaire distingue les siennes,
 * un membre précise le propriétaire des bibliothèques partagées.
 */
export function libraryDisplayName(
  library: Pick<LibrarySummary, "name" | "role" | "ownerName">,
): string {
  return library.role === "member"
    ? `${library.name} (${library.ownerName})`
    : library.name;
}
