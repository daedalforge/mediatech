import { normalizeTags } from "../../domain/library.js";
import { cleanOptionalText } from "./text.js";

const MAX_TITLE_LENGTH = 120;
const MAX_TAG_LENGTH = 80;
const MAX_METADATA_TAGS = 3;

export interface MetadataTagSources {
  readonly type?: string | null | undefined;
  readonly series: readonly string[];
  readonly collection: readonly string[];
  readonly subjects: readonly string[];
}

function fold(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function isPrefixedBy(title: string, series: string): boolean {
  const foldedTitle = fold(title);
  const foldedSeries = fold(series);
  if (!foldedTitle.startsWith(foldedSeries)) return false;
  const rest = foldedTitle.slice(foldedSeries.length);
  return rest === "" || /^\s*[:.,–—-]/.test(rest);
}

/**
 * Compose le titre d'un tome avec sa série : « Série : Titre ».
 * La série n'est pas répétée quand le titre commence déjà par elle.
 */
export function composeSeriesTitle(
  series: readonly string[],
  title: string,
  maxLength = MAX_TITLE_LENGTH,
): string | null {
  const baseTitle = cleanOptionalText(title, maxLength);
  if (baseTitle === null) return null;
  const seriesTitle = cleanOptionalText(
    series.find((entry) => cleanOptionalText(entry, maxLength) !== null) ?? null,
    maxLength,
  );
  if (seriesTitle === null) return baseTitle;
  if (isPrefixedBy(baseTitle, seriesTitle)) return baseTitle;
  return cleanOptionalText(`${seriesTitle} : ${baseTitle}`, maxLength);
}

/**
 * Tags de métadonnées : type, séries, collection puis sujets, dédupliqués,
 * limités à trois et sans valeur vide ou trop longue.
 */
export function metadataTags(sources: MetadataTagSources): string[] {
  return normalizeTags([
    ...(sources.type ? [sources.type] : []),
    ...sources.series,
    ...sources.collection,
    ...sources.subjects,
  ])
    .filter((tag) => tag.length <= MAX_TAG_LENGTH)
    .slice(0, MAX_METADATA_TAGS);
}
