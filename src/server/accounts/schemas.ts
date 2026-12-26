import { z } from "zod";
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "../../domain/accounts.js";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "L'adresse e-mail est obligatoire.")
  .max(MAX_EMAIL_LENGTH, "L'adresse e-mail est trop longue.")
  .email("L'adresse e-mail est invalide.");

const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`)
  .max(MAX_PASSWORD_LENGTH, "Le mot de passe est trop long.")
  .refine((value) => value.trim() !== "", { message: "Le mot de passe est obligatoire." });

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, "Le nom est obligatoire.")
      .max(MAX_DISPLAY_NAME_LENGTH, "Le nom est trop long."),
    email: emailSchema,
    password: newPasswordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z
      .string()
      .min(1, "Le mot de passe est obligatoire.")
      .max(MAX_PASSWORD_LENGTH, "Le mot de passe est trop long."),
  })
  .strict();
