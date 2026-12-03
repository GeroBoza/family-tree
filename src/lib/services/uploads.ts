import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import { BadRequestError, NotFoundError } from "@/lib/api/errors";
import {
  assertAllowedContentType,
  buildObjectKey,
  createPresignedUpload,
  deleteObject,
  extensionForContentType,
  headObject,
  isS3Configured,
  MAX_PHOTO_BYTES,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/s3/client";
import { bumpTreeVersion, lockTreeRow } from "./concurrency";
import { cleanupOrphanPhoto } from "@/lib/services/photo-cleanup";

export async function initiateUpload(input: {
  treeId: string;
  userId: string;
  contentType: string;
  byteSize: number;
}) {
  if (!isS3Configured()) {
    throw new BadRequestError(
      "El almacenamiento de imágenes no está configurado (S3).",
    );
  }
  assertAllowedContentType(input.contentType);
  if (input.byteSize <= 0 || input.byteSize > MAX_PHOTO_BYTES) {
    throw new BadRequestError("El archivo supera el tamaño máximo de 5 MB.");
  }

  const objectKey = buildObjectKey(
    input.treeId,
    extensionForContentType(input.contentType),
  );
  const expiresAt = new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000);

  const upload = await prisma.upload.create({
    data: {
      id: createId(),
      treeId: input.treeId,
      userId: input.userId,
      objectKey,
      contentType: input.contentType,
      byteSize: input.byteSize,
      status: "PENDING",
      expiresAt,
    },
  });

  const signed = await createPresignedUpload({
    objectKey,
    contentType: input.contentType,
    contentLength: input.byteSize,
  });

  return { uploadId: upload.id, objectKey, ...signed, expiresAt };
}

export async function confirmUpload(input: {
  treeId: string;
  userId: string;
  uploadId: string;
  personId: string;
  expectedVersion: number;
}) {
  if (!isS3Configured()) {
    throw new BadRequestError("S3 no configurado.");
  }

  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);

    const upload = await tx.upload.findFirst({
      where: {
        id: input.uploadId,
        treeId: input.treeId,
        userId: input.userId,
      },
    });
    if (!upload) throw new NotFoundError("Carga no encontrada.");
    if (upload.status !== "PENDING") {
      throw new BadRequestError("Esta carga ya no está pendiente.");
    }
    if (upload.expiresAt.getTime() < Date.now()) {
      await tx.upload.update({
        where: { id: upload.id },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestError("La URL de carga venció. Solicitá una nueva.");
    }

    let head;
    try {
      head = await headObject(upload.objectKey);
    } catch {
      throw new BadRequestError("No se encontró el objeto subido en S3.");
    }

    const size = head.ContentLength ?? 0;
    const type = head.ContentType ?? "";
    if (size <= 0 || size > MAX_PHOTO_BYTES) {
      throw new BadRequestError("Tamaño de archivo inválido.");
    }
    if (type && type !== upload.contentType) {
      throw new BadRequestError("El tipo de archivo no coincide.");
    }

    const person = await tx.person.findFirst({
      where: { id: input.personId, treeId: input.treeId },
    });
    if (!person) throw new NotFoundError("Persona no encontrada.");

    const previousKey = person.photoObjectKey;

    await tx.upload.update({
      where: { id: upload.id },
      data: { status: "CONFIRMED", confirmedAt: new Date(), byteSize: size },
    });

    // Impedir reutilizar un permiso pendiente sobre un objeto ya confirmado:
    // cualquier otro PENDING con la misma key se marca expirado (clave única).
    await tx.person.update({
      where: { id: person.id },
      data: { photoObjectKey: upload.objectKey },
    });

    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);

    return { contentVersion: version, previousKey, objectKey: upload.objectKey };
  }).then(async (result) => {
    if (result.previousKey && result.previousKey !== result.objectKey) {
      await cleanupOrphanPhoto(result.previousKey);
    }
    return {
      contentVersion: result.contentVersion,
      objectKey: result.objectKey,
    };
  });
}

export async function cleanupExpiredUploads() {
  if (!isS3Configured()) return { expired: 0 };

  const expired = await prisma.upload.findMany({
    where: {
      status: "PENDING",
      expiresAt: { lt: new Date() },
    },
    take: 100,
  });

  for (const u of expired) {
    try {
      await deleteObject(u.objectKey);
    } catch {
      // el objeto puede no existir
    }
    await prisma.upload.update({
      where: { id: u.id },
      data: { status: "EXPIRED" },
    });
  }

  return { expired: expired.length };
}
