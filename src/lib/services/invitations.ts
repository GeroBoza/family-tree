import type { InvitationRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import { BadRequestError, NotFoundError } from "@/lib/api/errors";
import { ForbiddenError } from "@/lib/auth/permissions";
import {
  generateInviteToken,
  hashInviteToken,
} from "@/lib/domain/invitations/token";

export { generateInviteToken, hashInviteToken };

const DEFAULT_DAYS = 7;

export async function createInvitation(input: {
  treeId: string;
  userId: string;
  role?: InvitationRole;
  expiresInDays?: number;
}) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId: input.treeId, userId: input.userId } },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new ForbiddenError("Solo el propietario puede crear invitaciones.");
  }

  const role = input.role ?? "EDITOR";
  if (role === ("OWNER" as InvitationRole)) {
    throw new BadRequestError("La invitación no puede asignar el rol OWNER.");
  }

  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token);
  const days = input.expiresInDays ?? DEFAULT_DAYS;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const invitation = await prisma.treeInvitation.create({
    data: {
      id: createId(),
      treeId: input.treeId,
      tokenHash,
      role,
      expiresAt,
      createdById: input.userId,
    },
  });

  return { invitation, token };
}

export async function listInvitations(treeId: string, userId: string) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new ForbiddenError();
  }

  return prisma.treeInvitation.findMany({
    where: { treeId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      role: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
      createdById: true,
    },
  });
}

export async function revokeInvitation(
  treeId: string,
  invitationId: string,
  userId: string,
) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new ForbiddenError();
  }

  const invitation = await prisma.treeInvitation.findFirst({
    where: { id: invitationId, treeId },
  });
  if (!invitation) throw new NotFoundError("Invitación no encontrada.");

  return prisma.treeInvitation.update({
    where: { id: invitation.id },
    data: { revokedAt: new Date() },
  });
}

export type InvitePreview =
  | { status: "ok"; treeName: string; role: InvitationRole; expiresAt: Date }
  | { status: "invalid" | "expired" | "revoked" };

/** Vista previa pública: solo nombre del árbol y rol, sin personas ni fotos. */
export async function previewInvitation(token: string): Promise<InvitePreview> {
  const tokenHash = hashInviteToken(token);
  const invitation = await prisma.treeInvitation.findUnique({
    where: { tokenHash },
    include: { tree: { select: { name: true } } },
  });

  if (!invitation) return { status: "invalid" };
  if (invitation.revokedAt) return { status: "revoked" };
  if (invitation.expiresAt.getTime() < Date.now()) return { status: "expired" };

  return {
    status: "ok",
    treeName: invitation.tree.name,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
  };
}

/**
 * Aceptación idempotente: si ya es miembro, no duplica ni cambia el rol.
 */
export async function acceptInvitation(token: string, userId: string) {
  const tokenHash = hashInviteToken(token);

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.treeInvitation.findUnique({
      where: { tokenHash },
    });

    if (!invitation) {
      throw new BadRequestError("El enlace de invitación no es válido.");
    }
    if (invitation.revokedAt) {
      throw new BadRequestError("Esta invitación fue revocada.");
    }
    if (invitation.expiresAt.getTime() < Date.now()) {
      throw new BadRequestError("Esta invitación venció.");
    }
    if (invitation.role === ("OWNER" as InvitationRole)) {
      throw new BadRequestError("La invitación no puede asignar OWNER.");
    }

    const existing = await tx.treeMember.findUnique({
      where: {
        treeId_userId: { treeId: invitation.treeId, userId },
      },
    });

    if (existing) {
      return {
        treeId: invitation.treeId,
        role: existing.role,
        alreadyMember: true as const,
      };
    }

    await tx.treeMember.create({
      data: {
        id: createId(),
        treeId: invitation.treeId,
        userId,
        role: invitation.role,
      },
    });

    return {
      treeId: invitation.treeId,
      role: invitation.role,
      alreadyMember: false as const,
    };
  });
}
