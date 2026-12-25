import type { IconName } from "./icons.js";
import type { ReadingStatus } from "../domain/types.js";

export type FilterKey = "all" | ReadingStatus;

export interface FilterConfig {
  readonly key: FilterKey;
  readonly tabLabel: string;
  readonly emptyIcon?: IconName;
  readonly emptyTitle?: string;
  readonly emptyText?: string;
}

export const FILTER_ORDER: readonly FilterKey[] = ["all", "to-read", "reading", "read"];

export const FILTERS: Record<FilterKey, FilterConfig> = {
  all: { key: "all", tabLabel: "Tous" },
  "to-read": {
    key: "to-read",
    tabLabel: "À lire",
    emptyIcon: "i-bookmark",
    emptyTitle: "Aucun livre à lire.",
    emptyText: "Ajoutez un livre avec le statut «\u00A0À lire\u00A0»\u00A0: il apparaîtra ici.",
  },
  reading: {
    key: "reading",
    tabLabel: "En cours",
    emptyIcon: "i-reading",
    emptyTitle: "Aucune lecture en cours.",
    emptyText: "Ouvrez un livre depuis la liste pour le passer en cours.",
  },
  read: {
    key: "read",
    tabLabel: "Lus",
    emptyIcon: "i-check-circle",
    emptyTitle: "Aucun livre lu pour l’instant.",
    emptyText: "Les livres que vous terminez apparaîtront ici.",
  },
};
