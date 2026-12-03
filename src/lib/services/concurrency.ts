import type { Prisma } from "@prisma/client";
import { ConflictError } from "@/lib/api/errors";

/**
 * Incrementa contentVersion de forma atómica si coincide expectedVersion.
 * Debe llamarse dentro de la misma transacción que muta el grafo familiar.
 */
export async function bumpTreeVersion(
  tx: Prisma.TransactionClient,
  treeId: string,
  expectedVersion: number,
): Promise<number> {
  const result = await tx.familyTree.updateMany({
    where: { id: treeId, contentVersion: expectedVersion },
    data: { contentVersion: { increment: 1 } },
  });

  if (result.count !== 1) {
    const current = await tx.familyTree.findUnique({
      where: { id: treeId },
      select: { contentVersion: true },
    });
    throw new ConflictError(
      "El árbol fue modificado por otra persona. Revisá los cambios e intentá de nuevo.",
      current?.contentVersion,
    );
  }

  return expectedVersion + 1;
}

/** Bloqueo pesimista por fila del árbol (serializa mutaciones del grafo). */
export async function lockTreeRow(
  tx: Prisma.TransactionClient,
  treeId: string,
) {
  const rows = await tx.$queryRaw<Array<{ id: string; contentVersion: number }>>`
    SELECT id, contentVersion FROM family_tree WHERE id = ${treeId} FOR UPDATE
  `;
  if (!rows[0]) {
    throw new ConflictError("Árbol no encontrado.");
  }
  return rows[0];
}
