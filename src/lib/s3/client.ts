import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createId } from "@/lib/id";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const READ_URL_TTL_SECONDS = 60 * 15;
export const UPLOAD_URL_TTL_SECONDS = 60 * 10;

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}`);
  return v;
}

export function isS3Configured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_REGION &&
      (process.env.S3_BUCKET || process.env.AWS_BUCKET_NAME),
  );
}

export function getS3Client(): S3Client {
  return new S3Client({
    region: requireEnv("AWS_REGION"),
    credentials: {
      accessKeyId: requireEnv("AWS_ACCESS_KEY_ID"),
      secretAccessKey: requireEnv("AWS_SECRET_ACCESS_KEY"),
    },
    // Evita x-amz-checksum-* en URLs firmadas (rompe CORS en uploads del navegador).
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

export function getBucket(): string {
  const bucket = process.env.S3_BUCKET || process.env.AWS_BUCKET_NAME;
  if (!bucket) throw new Error("Falta la variable de entorno S3_BUCKET");
  return bucket;
}

/** Prefijo dentro del bucket (carpeta `family-tree` por defecto). */
export function getObjectPrefix(): string {
  const raw = process.env.S3_PREFIX || "family-tree";
  return raw.replace(/^\/+|\/+$/g, "");
}

export function assertAllowedContentType(contentType: string): void {
  if (!ALLOWED_TYPES.has(contentType)) {
    throw new Error("Solo se permiten JPEG, PNG o WebP.");
  }
}

export function buildObjectKey(treeId: string, ext: string): string {
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  return `${getObjectPrefix()}/trees/${treeId}/photos/${createId()}.${safeExt}`;
}

export async function createPresignedUpload(input: {
  objectKey: string;
  contentType: string;
  contentLength: number;
}): Promise<{ url: string; headers: Record<string, string> }> {
  assertAllowedContentType(input.contentType);
  if (input.contentLength <= 0 || input.contentLength > MAX_PHOTO_BYTES) {
    throw new Error("El archivo supera el tamaño máximo de 5 MB.");
  }

  const client = getS3Client();
  // Solo ContentType en la firma: Content-Length + checksums suelen romper el PUT desde el browser.
  const command = new PutObjectCommand({
    Bucket: getBucket(),
    Key: input.objectKey,
    ContentType: input.contentType,
  });

  const url = await getSignedUrl(client, command, {
    expiresIn: UPLOAD_URL_TTL_SECONDS,
    signableHeaders: new Set(["content-type"]),
  });

  return {
    url,
    headers: {
      "Content-Type": input.contentType,
    },
  };
}

export async function createPresignedReadUrl(objectKey: string): Promise<string> {
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const client = getS3Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: getBucket(), Key: objectKey }),
    { expiresIn: READ_URL_TTL_SECONDS },
  );
}

export async function headObject(objectKey: string) {
  const client = getS3Client();
  return client.send(
    new HeadObjectCommand({ Bucket: getBucket(), Key: objectKey }),
  );
}

export async function deleteObject(objectKey: string): Promise<void> {
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({ Bucket: getBucket(), Key: objectKey }),
  );
}

export function extensionForContentType(contentType: string): string {
  switch (contentType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return "jpg";
  }
}
