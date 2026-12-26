import type { FastifyInstance } from "fastify";
import { createLibrary, renameLibrary, sameLibraryName } from "../../domain/accounts.js";
import type {
  InvitationForUser,
  LibraryMembersResponse,
  LibrarySummary,
} from "../../shared/api.js";
import { currentAccount } from "../accounts/guard.js";
import type { AccountsService } from "../accounts/service.js";
import { validationErrorMessage } from "../validation.js";
import type { LibrariesStore } from "./repository.js";
import {
  createLibrarySchema,
  inviteMemberSchema,
  invitationParamsSchema,
  libraryIdParamsSchema,
  libraryInvitationParamsSchema,
  libraryMemberParamsSchema,
  updateLibrarySchema,
} from "./schema.js";

export interface LibraryRoutesOptions {
  readonly libraries: LibrariesStore;
  readonly accounts: AccountsService;
  readonly now: () => Date;
  readonly newId: () => string;
}

function libraryNotFound(libraryId: string): { error: string } {
  return { error: `Bibliothèque introuvable : ${libraryId}.` };
}

function duplicateName(): { error: string } {
  return { error: "Vous avez déjà une bibliothèque avec ce nom." };
}

function ownerOnly(): { error: string } {
  return { error: "Action réservée au propriétaire." };
}

function memberNotFound(userId: string): { error: string } {
  return { error: `Membre introuvable : ${userId}.` };
}

function invitationNotFound(invitationId: string): { error: string } {
  return { error: `Invitation introuvable : ${invitationId}.` };
}

function nameAlreadyUsed(
  libraries: LibrariesStore,
  ownerId: string,
  name: string,
  exceptId?: string,
): boolean {
  return libraries
    .listOwnedBy(ownerId)
    .some((library) => library.id !== exceptId && sameLibraryName(library.name, name));
}

export function registerLibraryRoutes(app: FastifyInstance, options: LibraryRoutesOptions): void {
  app.get("/api/libraries", async (request): Promise<LibrarySummary[]> => {
    return options.libraries.listForUser(currentAccount(request).id);
  });

  app.get("/api/libraries/:libraryId", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForUser(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    return library;
  });

  app.post("/api/libraries", async (request, reply) => {
    const parsed = createLibrarySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const owner = currentAccount(request);
    if (nameAlreadyUsed(options.libraries, owner.id, parsed.data.name)) {
      return reply.code(409).send(duplicateName());
    }
    const library = createLibrary(
      { id: options.newId(), ownerId: owner.id, name: parsed.data.name },
      options.now().toISOString(),
    );
    options.libraries.insert(library);
    const created = options.libraries.findByIdForUser(library.id, owner.id);
    if (!created) throw new Error("Bibliothèque créée introuvable.");
    return reply.code(201).send(created);
  });

  app.patch("/api/libraries/:libraryId", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const owner = currentAccount(request);
    const existing = options.libraries.findByIdForUser(params.data.libraryId, owner.id);
    if (!existing) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    if (existing.role !== "owner") return reply.code(403).send(ownerOnly());
    const parsed = updateLibrarySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    if (nameAlreadyUsed(options.libraries, owner.id, parsed.data.name, existing.id)) {
      return reply.code(409).send(duplicateName());
    }
    const updated = renameLibrary(existing, parsed.data.name);
    options.libraries.rename(updated.id, owner.id, updated.name);
    return { ...existing, name: updated.name };
  });

  app.delete("/api/libraries/:libraryId", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const existing = options.libraries.findByIdForUser(params.data.libraryId, user.id);
    if (!existing) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    if (existing.role !== "owner") return reply.code(403).send(ownerOnly());
    const deleted = options.libraries.delete(params.data.libraryId, user.id);
    if (!deleted) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    return reply.code(204).send();
  });

  app.put("/api/libraries/:libraryId/default", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const library = options.libraries.findByIdForUser(params.data.libraryId, user.id);
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    options.libraries.setDefaultLibrary(user.id, library.id);
    return reply.code(204).send();
  });

  app.get("/api/libraries/:libraryId/members", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const library = options.libraries.findByIdForUser(
      params.data.libraryId,
      currentAccount(request).id,
    );
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    const response: LibraryMembersResponse = {
      members: options.libraries.listMembers(library.id),
      invitations: library.role === "owner" ? options.libraries.listInvitations(library.id) : [],
    };
    return response;
  });

  app.post("/api/libraries/:libraryId/invitations", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const owner = currentAccount(request);
    const library = options.libraries.findByIdForUser(params.data.libraryId, owner.id);
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    if (library.role !== "owner") return reply.code(403).send(ownerOnly());
    const parsed = inviteMemberSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationErrorMessage(parsed.error) });
    const target = options.accounts.findUserByEmail(parsed.data.email);
    if (!target) {
      return reply.code(404).send({ error: "Aucun compte n'utilise cette adresse e-mail." });
    }
    if (options.libraries.listMembers(library.id).some((member) => member.userId === target.id)) {
      return reply.code(409).send({ error: "Cette personne fait déjà partie de la bibliothèque." });
    }
    if (options.libraries.listInvitations(library.id).some((invitation) => invitation.email === target.email)) {
      return reply
        .code(409)
        .send({ error: "Une invitation est déjà en attente pour cette adresse e-mail." });
    }
    const invitation = {
      id: options.newId(),
      libraryId: library.id,
      email: target.email,
      invitedBy: owner.id,
      createdAt: options.now().toISOString(),
    };
    options.libraries.insertInvitation(invitation);
    return reply.code(201).send({
      id: invitation.id,
      libraryId: invitation.libraryId,
      email: invitation.email,
      createdAt: invitation.createdAt,
    });
  });

  app.delete("/api/libraries/:libraryId/invitations/:invitationId", async (request, reply) => {
    const params = libraryInvitationParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const library = options.libraries.findByIdForUser(params.data.libraryId, user.id);
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    if (library.role !== "owner") return reply.code(403).send(ownerOnly());
    const deleted = options.libraries.deleteInvitation(params.data.libraryId, params.data.invitationId);
    if (!deleted) return reply.code(404).send(invitationNotFound(params.data.invitationId));
    return reply.code(204).send();
  });

  app.delete("/api/libraries/:libraryId/members/:userId", async (request, reply) => {
    const params = libraryMemberParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const library = options.libraries.findByIdForUser(params.data.libraryId, user.id);
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    if (library.role !== "owner") return reply.code(403).send(ownerOnly());
    const member = options.libraries
      .listMembers(library.id)
      .find((candidate) => candidate.userId === params.data.userId);
    if (!member) return reply.code(404).send(memberNotFound(params.data.userId));
    if (member.role === "owner") {
      return reply.code(400).send({ error: "Le propriétaire ne peut pas être retiré de la bibliothèque." });
    }
    const removed = options.libraries.removeMember(library.id, member.userId);
    if (!removed) return reply.code(404).send(memberNotFound(member.userId));
    return reply.code(204).send();
  });

  app.post("/api/libraries/:libraryId/leave", async (request, reply) => {
    const params = libraryIdParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const library = options.libraries.findByIdForUser(params.data.libraryId, user.id);
    if (!library) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    if (library.role === "owner") {
      return reply.code(403).send({ error: "Le propriétaire ne peut pas quitter sa propre bibliothèque." });
    }
    const removed = options.libraries.removeMember(library.id, user.id);
    if (!removed) return reply.code(404).send(libraryNotFound(params.data.libraryId));
    return reply.code(204).send();
  });

  app.get("/api/invitations", async (request): Promise<InvitationForUser[]> => {
    return options.libraries.listInvitationsForEmail(currentAccount(request).email);
  });

  app.post("/api/invitations/:invitationId/accept", async (request, reply) => {
    const params = invitationParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const invitation = options.libraries.findInvitationById(params.data.invitationId);
    if (!invitation || invitation.email !== user.email) {
      return reply.code(404).send(invitationNotFound(params.data.invitationId));
    }
    options.libraries.acceptInvitation(invitation, user.id, options.now().toISOString());
    return reply.code(204).send();
  });

  app.post("/api/invitations/:invitationId/decline", async (request, reply) => {
    const params = invitationParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: validationErrorMessage(params.error) });
    const user = currentAccount(request);
    const invitation = options.libraries.findInvitationById(params.data.invitationId);
    if (!invitation || invitation.email !== user.email) {
      return reply.code(404).send(invitationNotFound(params.data.invitationId));
    }
    const declined = options.libraries.declineInvitationForEmail(invitation.id, user.email);
    if (!declined) return reply.code(404).send(invitationNotFound(invitation.id));
    return reply.code(204).send();
  });
}
