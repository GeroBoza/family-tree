import { createPresignedReadUrl, isS3Configured, READ_URL_TTL_SECONDS } from "@/lib/s3/client";

export type SignedPhoto = {
  objectKey: string;
  url: string;
  expiresAt: string;
};

export async function signPhotoKeys(
  keys: Array<string | null | undefined>,
): Promise<Map<string, SignedPhoto>> {
  const map = new Map<string, SignedPhoto>();
  if (!isS3Configured()) return map;

  const unique = [...new Set(keys.filter((k): k is string => Boolean(k)))];
  const expiresAt = new Date(Date.now() + READ_URL_TTL_SECONDS * 1000).toISOString();

  await Promise.all(
    unique.map(async (key) => {
      try {
        const url = await createPresignedReadUrl(key);
        map.set(key, { objectKey: key, url, expiresAt });
      } catch (e) {
        console.error("[s3] sign read", key, e);
      }
    }),
  );

  return map;
}
