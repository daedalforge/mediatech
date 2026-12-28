import { useCallback, useEffect, useState } from "react";
import type { User } from "../domain/types.js";
import { libraryApi, type LibraryApi } from "./api.js";
import { AuthScreen } from "./components/AuthScreen.js";
import { IconSprite } from "./icons.js";
import { toErrorMessage } from "./format.js";
import { isInstallPromptEvent, type InstallPromptEvent } from "./pwa.js";
import { ThemeProvider } from "./theme-context.js";
import { Workspace } from "./Workspace.js";

interface AppProps {
  readonly api?: LibraryApi;
}

type SessionState =
  | { readonly status: "loading" }
  | { readonly status: "anonymous" }
  | { readonly status: "authenticated"; readonly user: User }
  | { readonly status: "error"; readonly message: string };

export function App({ api = libraryApi }: AppProps) {
  const [session, setSession] = useState<SessionState>({ status: "loading" });
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(false);

  const checkSession = useCallback(async (): Promise<void> => {
    setSession({ status: "loading" });
    try {
      const user = await api.getCurrentUser();
      setSession(user ? { status: "authenticated", user } : { status: "anonymous" });
    } catch (error) {
      setSession({
        status: "error",
        message: toErrorMessage(error, "Impossible de vérifier votre session."),
      });
    }
  }, [api]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    const handleBeforeInstall = (event: Event): void => {
      if (!isInstallPromptEvent(event)) return;
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = (): void => {
      setInstallPrompt(null);
      setAppInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleAuthenticated = useCallback((user: User): void => {
    setSession({ status: "authenticated", user });
  }, []);

  const handleLogout = useCallback(async (): Promise<void> => {
    await api.logout();
    setSession({ status: "anonymous" });
  }, [api]);

  return (
    <>
      <a className="skip-link" href="#main">Aller au contenu</a>
      <IconSprite />

      {session.status === "loading" ? (
        <main className="auth-page" id="main">
          <div className="auth-card auth-card--state" role="status" aria-live="polite">
            <div className="brand auth-card__brand">
              <span className="brand__name">Mediatech</span>
              <span className="brand__sub">Carnet de lecture</span>
            </div>
            <p className="auth-state__text">Chargement de votre session…</p>
          </div>
        </main>
      ) : null}

      {session.status === "anonymous" ? (
        <AuthScreen api={api} onAuthenticated={handleAuthenticated} />
      ) : null}

      {session.status === "error" ? (
        <main className="auth-page" id="main">
          <div className="auth-card">
            <div className="brand auth-card__brand">
              <span className="brand__name">Mediatech</span>
              <span className="brand__sub">Carnet de lecture</span>
            </div>
            <h1 className="auth-title">Connexion impossible</h1>
            <div className="error-summary auth-error" role="alert">
              <p>{session.message}</p>
            </div>
            <button className="btn btn--primary auth-submit" type="button" onClick={() => void checkSession()}>
              Réessayer
            </button>
          </div>
        </main>
      ) : null}

      {session.status === "authenticated" ? (
        <ThemeProvider api={api} userId={session.user.id}>
          <Workspace
            api={api}
            user={session.user}
            onLogout={handleLogout}
            installPrompt={installPrompt}
            appInstalled={appInstalled}
            onInstallPromptConsumed={() => setInstallPrompt(null)}
          />
        </ThemeProvider>
      ) : null}
    </>
  );
}
