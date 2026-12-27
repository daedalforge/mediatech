import { z } from "zod";
import {
  MAX_LOAN_COUNTERPARTY_LENGTH,
  isDateOnly,
} from "../../domain/loans.js";
import { LOAN_DIRECTIONS } from "../../domain/types.js";

const identifierSchema = z
  .string()
  .trim()
  .min(1, "Identifiant manquant.")
  .max(100, "Identifiant trop long.");

const dateSchema = z
  .string()
  .trim()
  .refine(isDateOnly, "Date invalide (format attendu : AAAA-MM-JJ).");

const counterpartySchema = z
  .string()
  .trim()
  .min(1, "Le nom de la personne est obligatoire.")
  .max(MAX_LOAN_COUNTERPARTY_LENGTH, "Le nom de la personne est trop long.");

export const libraryLoansParamsSchema = z.object({ libraryId: identifierSchema });

export const bookLoansParamsSchema = z.object({
  libraryId: identifierSchema,
  id: identifierSchema,
});

export const loanParamsSchema = z.object({
  libraryId: identifierSchema,
  id: identifierSchema,
  loanId: identifierSchema,
});

export const createLoanSchema = z
  .object({
    direction: z.enum(LOAN_DIRECTIONS),
    counterparty: counterpartySchema,
    loanedOn: dateSchema.optional(),
    dueOn: dateSchema.nullable().optional(),
  })
  .strict();

export const updateLoanSchema = z
  .object({
    direction: z.enum(LOAN_DIRECTIONS).optional(),
    counterparty: counterpartySchema.optional(),
    loanedOn: dateSchema.optional(),
    dueOn: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Aucune modification fournie." });
