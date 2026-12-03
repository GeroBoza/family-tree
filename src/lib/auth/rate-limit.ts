import { prisma } from "@/lib/db/prisma";

const WINDOWS: Record<string, { max: number; windowMs: number; blockMs: number }> = {
  "sign-in": { max: 8, windowMs: 15 * 60_000, blockMs: 15 * 60_000 },
  "sign-up": { max: 5, windowMs: 60 * 60_000, blockMs: 30 * 60_000 },
  "password-reset": { max: 5, windowMs: 60 * 60_000, blockMs: 30 * 60_000 },
};

export class RateLimitError extends Error {
  constructor(message = "Demasiados intentos. Probá de nuevo más tarde.") {
    super(message);
    this.name = "RateLimitError";
  }
}

export async function assertWithinRateLimit(
  key: string,
  action: keyof typeof WINDOWS,
): Promise<void> {
  const cfg = WINDOWS[action];
  if (!cfg) return;

  const now = new Date();
  const row = await prisma.authRateLimit.findUnique({
    where: { key_action: { key, action } },
  });

  if (row?.blockedUntil && row.blockedUntil > now) {
    throw new RateLimitError();
  }

  if (!row || now.getTime() - row.windowStart.getTime() > cfg.windowMs) {
    await prisma.authRateLimit.upsert({
      where: { key_action: { key, action } },
      create: { key, action, attempts: 1, windowStart: now, blockedUntil: null },
      update: { attempts: 1, windowStart: now, blockedUntil: null },
    });
    return;
  }

  const attempts = row.attempts + 1;
  const blockedUntil =
    attempts >= cfg.max ? new Date(now.getTime() + cfg.blockMs) : null;

  await prisma.authRateLimit.update({
    where: { key_action: { key, action } },
    data: { attempts, blockedUntil },
  });

  if (blockedUntil) throw new RateLimitError();
}
