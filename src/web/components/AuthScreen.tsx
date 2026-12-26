import { useEffect, useRef, useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "../../domain/accounts.js";
import type { User } from "../../domain/types.js";
import type { LibraryApi } from "../api.js";
import { toErrorMessage } from "../format.js";
import { Icon } from "../icons.js";

type Mode = "login" | "register";

interface FieldErrors {
  displayName?: string;
  email?: string;
  password?: string;
  confirmation?: string;
}

interface AuthScreenProps {
  readonly api: Pick<LibraryApi, "login" | "register">;
  readonly onAuthenticated: (user: User) => void;
}

function validate(mode: Mode, displayName: string, email: string, password: string, confirmation: string): FieldErrors {
  const errors: FieldErrors = {};
  if (mode === "register" && displayName.trim() === "") errors.displayName = "Le nom est obligatoire.";
  if (email.trim() === "") errors.email = "L'adresse e-mail est obligatoire.";
  if (mode === "login") {
    if (password === "") errors.password = "Le mot de passe est obligatoire.";
    return errors;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`;
  }
  if (confirmation === "") errors.confirmation = "Confirmez le mot de passe.";
  else if (confirmation !== password) {
    errors.confirmation = "Les deux mots de passe ne correspondent pas.";
  }
  return errors;
}

export function AuthScreen({ api, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<Mode>("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === "register") displayNameRef.current?.focus();
    else emailRef.current?.focus();
  }, [mode]);

  function switchMode(next: Mode): void {
    setMode(next);
    setErrors({});
    setServerError("");
    setPassword("");
    setConfirmation("");
    if (next === "register") setDisplayName("");
  }

  function clearFieldError(field: keyof FieldErrors): void {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
    if (serverError) setServerError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = validate(mode, displayName, email, password, confirmation);
    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      setServerError("");
      if (nextErrors.displayName) displayNameRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      else if (nextErrors.password) passwordRef.current?.focus();
      else confirmationRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setErrors({});
    setServerError("");
    try {
      const user =
        mode === "login"
          ? await api.login({ email: email.trim(), password })
          : await api.register({ displayName: displayName.trim(), email: email.trim(), password });
      onAuthenticated(user);
    } catch (error) {
      setServerError(
        toErrorMessage(
          error,
          mode === "login" ? "La connexion a échoué." : "La création du compte a échoué.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page" id="main">
      <div className="auth-card">
        <div className="brand auth-card__brand">
          <span className="brand__name">Mediatech</span>
          <span className="brand__sub">Carnet de lecture</span>
        </div>
        <h1 className="auth-title" id="auth-title">
          {mode === "login" ? "Se connecter" : "Créer un compte"}
        </h1>
        <p className="auth-lede">
          {mode === "login"
            ? "Retrouvez vos bibliothèques et vos livres."
            : "Rassemblez vos livres dans vos propres bibliothèques."}
        </p>

        {serverError ? (
          <div className="error-summary auth-error" role="alert">
            <p>{serverError}</p>
          </div>
        ) : null}

        <form
          className="form auth-form"
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
          aria-labelledby="auth-title"
          aria-busy={submitting}
        >
          {mode === "register" ? (
            <div className="field field--first">
              <label className="field__label" htmlFor="auth-display-name">Nom affiché</label>
              <input
                ref={displayNameRef}
                className="input"
                id="auth-display-name"
                name="displayName"
                type="text"
                maxLength={80}
                autoComplete="name"
                required
                aria-invalid={errors.displayName ? true : undefined}
                aria-describedby={errors.displayName ? "auth-display-name-error" : undefined}
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  clearFieldError("displayName");
                }}
              />
              {errors.displayName ? (
                <p className="field__error" id="auth-display-name-error">
                  <Icon name="i-alert" />
                  <span>{errors.displayName}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className={`field${mode === "login" ? " field--first" : ""}`}>
            <label className="field__label" htmlFor="auth-email">Adresse e-mail</label>
            <input
              ref={emailRef}
              className="input"
              id="auth-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "auth-email-error" : undefined}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError("email");
              }}
            />
            {errors.email ? (
              <p className="field__error" id="auth-email-error">
                <Icon name="i-alert" />
                <span>{errors.email}</span>
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="auth-password">Mot de passe</label>
            <input
              ref={passwordRef}
              className="input"
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={
                mode === "register"
                  ? errors.password
                    ? "auth-password-hint auth-password-error"
                    : "auth-password-hint"
                  : errors.password
                    ? "auth-password-error"
                    : undefined
              }
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError("password");
              }}
            />
            {mode === "register" ? (
              <p className="field__hint" id="auth-password-hint">
                {MIN_PASSWORD_LENGTH} caractères minimum.
              </p>
            ) : null}
            {errors.password ? (
              <p className="field__error" id="auth-password-error">
                <Icon name="i-alert" />
                <span>{errors.password}</span>
              </p>
            ) : null}
          </div>

          {mode === "register" ? (
            <div className="field">
              <label className="field__label" htmlFor="auth-password-confirm">Confirmer le mot de passe</label>
              <input
                ref={confirmationRef}
                className="input"
                id="auth-password-confirm"
                name="passwordConfirmation"
                type="password"
                autoComplete="new-password"
                required
                aria-invalid={errors.confirmation ? true : undefined}
                aria-describedby={errors.confirmation ? "auth-password-confirm-error" : undefined}
                value={confirmation}
                onChange={(event) => {
                  setConfirmation(event.target.value);
                  clearFieldError("confirmation");
                }}
              />
              {errors.confirmation ? (
                <p className="field__error" id="auth-password-confirm-error">
                  <Icon name="i-alert" />
                  <span>{errors.confirmation}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <button className="btn btn--primary auth-submit" type="submit" disabled={submitting}>
            {submitting
              ? mode === "login"
                ? "Connexion…"
                : "Création du compte…"
              : mode === "login"
                ? "Se connecter"
                : "Créer mon compte"}
          </button>
        </form>

        <p className="auth-switch">
          {mode === "login" ? "Pas encore de compte ?" : "Déjà un compte ?"}{" "}
          <button
            className="linklike"
            type="button"
            onClick={() => switchMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "Créer un compte" : "Se connecter"}
          </button>
        </p>
      </div>
    </main>
  );
}
