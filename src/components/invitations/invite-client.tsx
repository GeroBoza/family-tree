"use client";

import { apiFetch } from "@/lib/api-client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { APP_NAME } from "@/lib/brand";
import { useSession } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function InviteClient({ token }: { token: string }) {
  const router = useRouter();
  const { data: session, isPending: sessionLoading } = useSession();

  const preview = useQuery({
    queryKey: ["invite", token],
    queryFn: async () => {
      const res = await apiFetch(`/api/invitations/${encodeURIComponent(token)}`);
      return res.json();
    },
  });

  const accept = useMutation({
    mutationFn: async () => {
      const res = await apiFetch(`/api/invitations/${encodeURIComponent(token)}`, {
        method: "POST",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "No se pudo aceptar");
      return body as { treeId: string; alreadyMember: boolean };
    },
    onSuccess: (data) => {
      router.push(`/arboles/${data.treeId}`);
    },
  });

  const next = `/invitar/${token}`;

  return (
    <main className="relative flex min-h-full flex-1 items-center justify-center px-4 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0 board-dots opacity-50" />
      <Card className="relative w-full max-w-md">
        <CardHeader>
          <p className="font-[family-name:var(--font-display)] text-2xl">{APP_NAME}</p>
          <CardTitle>Invitación familiar</CardTitle>
          <CardDescription>
            Antes de aceptar no se muestran personas, fotos ni biografías.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {preview.isLoading || sessionLoading ? <p>Cargando…</p> : null}
          {preview.data?.status === "invalid" ? (
            <p className="text-red-700">Este enlace no es válido.</p>
          ) : null}
          {preview.data?.status === "expired" ? (
            <p className="text-red-700">Este enlace venció. Pedile uno nuevo al propietario.</p>
          ) : null}
          {preview.data?.status === "revoked" ? (
            <p className="text-red-700">Esta invitación fue revocada.</p>
          ) : null}
          {preview.data?.status === "ok" && !sessionLoading ? (
            <>
              <p>
                Te invitaron a <strong>{preview.data.treeName}</strong> como{" "}
                <strong>
                  {preview.data.role === "ORGANIZER"
                    ? "Organizador"
                    : preview.data.role === "EDITOR"
                      ? "Editor"
                      : preview.data.role === "VIEWER"
                        ? "Lector"
                        : preview.data.role}
                </strong>
                .
              </p>
              {!session?.user ? (
                <div className="flex flex-col gap-2">
                  <Button asChild>
                    <Link href={`/registro?next=${encodeURIComponent(next)}`}>
                      Crear cuenta y continuar
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href={`/login?next=${encodeURIComponent(next)}`}>
                      Ya tengo cuenta
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button onClick={() => accept.mutate()} disabled={accept.isPending}>
                    {accept.isPending ? "Aceptando…" : "Aceptar invitación"}
                  </Button>
                  {accept.error ? (
                    <p className="text-sm text-red-700">{(accept.error as Error).message}</p>
                  ) : null}
                </div>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
