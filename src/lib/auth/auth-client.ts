"use client";

import { useEffect, useState } from "react";
import { createAuthClient } from "better-auth/react";

const baseURL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:4000";

export const authClient = createAuthClient({
  baseURL,
});

export const { signIn, signUp, signOut, useSession } = authClient;

export async function refreshSession() {
  await authClient.$store.atoms.session.get().refetch();
}

export function useFreshSession() {
  const session = useSession();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve(session.refetch()).finally(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, [session.refetch]);

  return {
    ...session,
    isPending: session.isPending || !ready,
  };
}
