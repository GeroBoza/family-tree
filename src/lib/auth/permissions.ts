import "server-only";
import type { MemberRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export class ForbiddenError extends Error {
  constructor(message = "No tenés permiso para esta acción.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "No encontrado.") {
    super(message);
    this.name = "NotFoundError";
  }
}

const RANK: Record<MemberRole, number> = {
  VIEWER: 1,
  EDITOR: 2,
  OWNER: 3,
};

export async function getMembership(userId: string, treeId: string) {
  return prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
}

export async function requireMembership(
  userId: string,
  treeId: string,
  minRole: MemberRole = "VIEWER",
) {
  const membership = await getMembership(userId, treeId);
  if (!membership) {
    throw new ForbiddenError("No sos miembro de este árbol.");
  }
  if (RANK[membership.role] < RANK[minRole]) {
    throw new ForbiddenError();
  }
  return membership;
}

export function canEdit(role: MemberRole): boolean {
  return RANK[role] >= RANK.EDITOR;
}

export function canManage(role: MemberRole): boolean {
  return role === "OWNER";
}
