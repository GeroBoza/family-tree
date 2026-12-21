"use client";

import { createAuthClient } from "better-auth/react";
import { clearSessionToken, getSessionToken, setSessionToken } from "./token";

const baseURL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:4000";

export const authClient = createAuthClient({
  baseURL,
  fetchOptions: {
    credentials: "omit",
    auth: {
      type: "Bearer",
      token: () => getSessionToken() ?? "",
    },
    onSuccess(ctx) {
      const token = ctx.response.headers.get("set-auth-token");
      if (token) setSessionToken(token);
    },
  },
});

export const { signIn, signUp, useSession } = authClient;

export async function signOut() {
  try {
    await authClient.signOut();
  } finally {
    clearSessionToken();
  }
}
