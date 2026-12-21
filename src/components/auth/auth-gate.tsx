"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useFreshSession } from "@/lib/auth/auth-client";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { data, isPending } = useFreshSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isPending && !data?.user) {
      const next = encodeURIComponent(pathname || "/dashboard");
      router.replace(`/login?next=${next}`);
    }
  }, [isPending, data?.user, pathname, router]);

  if (isPending) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-neutral-600">
        Cargando sesión…
      </div>
    );
  }

  if (!data?.user) {
    return null;
  }

  return children;
}
