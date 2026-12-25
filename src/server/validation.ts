import type { ZodError } from "zod";

/** Première erreur de validation, avec le chemin du champ, sans exposer de détail interne. */
export function validationErrorMessage(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Données invalides.";
  const path = issue.path.join(".");
  return path ? `${path} : ${issue.message}` : issue.message;
}
