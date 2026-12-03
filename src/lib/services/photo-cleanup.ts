import { prisma } from "@/lib/db/prisma";
import { deleteObject, isS3Configured } from "@/lib/s3/client";

/**
 * Elimina un objeto S3 si ninguna persona lo referencia y marca Uploads asociados.
 * No propaga el error al caller (la persona ya pudo borrarse); registra fallos.
 */
export async function cleanupOrphanPhoto(
  objectKey: string | null | undefined,
): Promise<{ deleted: boolean; reason?: string }> {
  if (!objectKey) {
    return { deleted: false, reason: "sin-foto" };
  }
  if (!isS3Configured()) {
    return { deleted: false, reason: "s3-no-configurado" };
  }

  const stillUsed = await prisma.person.count({
    where: { photoObjectKey: objectKey },
  });
  if (stillUsed > 0) {
    return { deleted: false, reason: "aun-referenciada" };
  }

  try {
    await deleteObject(objectKey);
    await prisma.upload.updateMany({
      where: { objectKey, status: { not: "DELETED" } },
      data: { status: "DELETED" },
    });
    return { deleted: true };
  } catch (error) {
    console.error("[s3] cleanupOrphanPhoto falló", { objectKey, error });
    return { deleted: false, reason: "error-s3" };
  }
}
