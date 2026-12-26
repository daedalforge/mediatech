/** Événement non standard émis par Chromium quand l'application peut être installée. */
export interface InstallPromptEvent extends Event {
  readonly prompt: () => Promise<void>;
  readonly userChoice: Promise<{
    readonly outcome: "accepted" | "dismissed";
    readonly platform: string;
  }>;
}

export function isInstallPromptEvent(event: Event): event is InstallPromptEvent {
  if (!("prompt" in event) || !("userChoice" in event)) return false;
  const prompt = (event as { prompt?: unknown }).prompt;
  const userChoice = (event as { userChoice?: unknown }).userChoice;
  return (
    typeof prompt === "function" &&
    typeof userChoice === "object" &&
    userChoice !== null &&
    "then" in userChoice
  );
}

/** Vrai quand l'application est déjà lancée en mode installé (iOS ou navigateur). */
export function isStandaloneDisplayMode(): boolean {
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches
  ) {
    return true;
  }
  return (navigator as Navigator & { readonly standalone?: boolean }).standalone === true;
}
