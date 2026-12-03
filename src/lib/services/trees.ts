import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import { BadRequestError, NotFoundError } from "@/lib/api/errors";
import { ForbiddenError } from "@/lib/auth/permissions";

export async function listTreesForUser(userId: string) {
  const memberships = await prisma.treeMember.findMany({
    where: { userId },
    include: {
      tree: {
        select: {
          id: true,
          name: true,
          description: true,
          contentVersion: true,
          updatedAt: true,
          createdAt: true,
          _count: { select: { people: true, members: true } },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  return memberships.map((m) => ({
    role: m.role,
    joinedAt: m.joinedAt,
    tree: m.tree,
  }));
}

export async function createTree(
  userId: string,
  input: { name: string; description?: string | null },
) {
  const name = input.name.trim();
  if (!name) throw new BadRequestError("El nombre del árbol es obligatorio.");

  return prisma.$transaction(async (tx) => {
    const tree = await tx.familyTree.create({
      data: {
        id: createId(),
        name,
        description: input.description?.trim() || null,
      },
    });
    await tx.treeMember.create({
      data: {
        id: createId(),
        treeId: tree.id,
        userId,
        role: "OWNER",
      },
    });
    return tree;
  });
}

export async function updateTreeMeta(
  userId: string,
  treeId: string,
  input: { name?: string; description?: string | null },
) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new ForbiddenError("Solo el propietario puede editar la configuración.");
  }

  return prisma.familyTree.update({
    where: { id: treeId },
    data: {
      name: input.name?.trim(),
      description:
        input.description === undefined
          ? undefined
          : input.description?.trim() || null,
    },
  });
}

export async function deleteTree(userId: string, treeId: string) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new ForbiddenError("Solo el propietario puede eliminar el árbol.");
  }

  const counts = await prisma.familyTree.findUnique({
    where: { id: treeId },
    select: {
      name: true,
      _count: {
        select: { people: true, members: true, partnerships: true, parentLinks: true },
      },
    },
  });
  if (!counts) throw new NotFoundError("Árbol no encontrado.");

  await prisma.familyTree.delete({ where: { id: treeId } });
  return counts;
}

export async function leaveTree(userId: string, treeId: string) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!membership) throw new NotFoundError("No sos miembro de este árbol.");
  if (membership.role === "OWNER") {
    throw new BadRequestError(
      "El propietario no puede abandonar el árbol. Transferí la propiedad o eliminalo.",
    );
  }
  await prisma.treeMember.delete({ where: { id: membership.id } });
}

export async function getTreeSnapshot(treeId: string) {
  const tree = await prisma.familyTree.findUnique({
    where: { id: treeId },
    include: {
      people: { orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }] },
      parentLinks: { orderBy: [{ childId: "asc" }, { parentId: "asc" }] },
      partnerships: { orderBy: { id: "asc" } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
  if (!tree) throw new NotFoundError("Árbol no encontrado.");
  return tree;
}
