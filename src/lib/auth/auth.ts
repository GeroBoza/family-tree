import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prisma } from "@/lib/db/prisma";
import { sendPasswordResetEmail } from "@/lib/email/send";
import { normalizeEmail } from "@/lib/utils";
import { assertWithinRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

function clientKey(request: Request | undefined, email?: string): string {
  const forwarded = request?.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";
  return `${ip}:${(email ?? "").toLowerCase()}`;
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "mysql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    sendResetPassword: async ({ user, url }) => {
      void sendPasswordResetEmail(user.email, url);
    },
    resetPasswordTokenExpiresIn: 60 * 60,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            email: normalizeEmail(user.email),
          },
        }),
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      try {
        if (ctx.path === "/sign-in/email") {
          const email = String(ctx.body?.email ?? "");
          await assertWithinRateLimit(clientKey(ctx.request, email), "sign-in");
        }
        if (ctx.path === "/sign-up/email") {
          const email = String(ctx.body?.email ?? "");
          await assertWithinRateLimit(clientKey(ctx.request, email), "sign-up");
        }
        if (
          ctx.path === "/request-password-reset" ||
          ctx.path === "/forget-password"
        ) {
          const email = String(ctx.body?.email ?? "");
          await assertWithinRateLimit(
            clientKey(ctx.request, email),
            "password-reset",
          );
        }
      } catch (error) {
        if (error instanceof RateLimitError) {
          throw new APIError("TOO_MANY_REQUESTS", { message: error.message });
        }
        throw error;
      }
    }),
  },
});

export type Session = typeof auth.$Infer.Session;
