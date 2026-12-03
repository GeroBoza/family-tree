"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { APP_NAME } from "@/lib/brand";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  async function logout() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="tree-chrome sticky top-0 z-40 border-b backdrop-blur supports-[backdrop-filter]:bg-[var(--color-chrome)]/95">
        <div className="mx-auto flex h-14 w-full items-center justify-between px-4">
          <Link
            href="/dashboard"
            className="font-[family-name:var(--font-display)] text-xl tracking-tight"
          >
            {APP_NAME}
          </Link>
          <Button variant="ghost" size="sm" onClick={logout}>
            Cerrar sesión
          </Button>
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
