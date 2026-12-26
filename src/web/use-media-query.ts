import { useEffect, useState } from "react";

/** Requête utilisée pour basculer l'interface de la bibliothèque en mode mobile. */
export const MOBILE_MEDIA_QUERY = "(max-width: 640px)";

/**
 * Suit une media query CSS. Retourne `false` quand `matchMedia` n'existe pas
 * (par exemple dans un environnement de test sans navigateur).
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = (): void => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}
