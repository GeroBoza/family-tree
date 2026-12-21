"use client";

import { apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth/auth-client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trees } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

type TreeRow = {
  role: string;
  tree: {
    id: string;
    name: string;
    description: string | null;
    updatedAt: string;
    _count: { people: number; members: number };
  };
};

async function fetchTrees(): Promise<TreeRow[]> {
  const res = await apiFetch("/api/trees");
  if (!res.ok) throw new Error("No se pudieron cargar los árboles");
  const data = await res.json();
  return data.trees;
}

export function DashboardView() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const { data, isLoading, error } = useQuery({
    queryKey: ["trees", session?.user?.id],
    queryFn: fetchTrees,
    enabled: Boolean(session?.user?.id),
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await apiFetch("/api/trees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description: description || null }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Error al crear");
      return body.tree as { id: string };
    },
    onSuccess: (tree) => {
      qc.invalidateQueries({ queryKey: ["trees", session?.user?.id] });
      setOpen(false);
      setName("");
      setDescription("");
      router.push(`/arboles/${tree.id}`);
    },
    onError: (e: Error) => setFormError(e.message),
  });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight">
            Tus árboles
          </h1>
          <p className="mt-1 text-neutral-600">
            Creá varios árboles o unite a los de tu familia.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { setFormError(null); setOpen(true); }}>
            <Plus /> Nuevo árbol
          </Button>
        </div>
      </div>

      {isLoading || !session?.user ? <p>Cargando…</p> : null}
      {error ? <p className="text-red-700">No se pudieron cargar los árboles.</p> : null}

      {!isLoading && data && data.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trees className="text-[var(--color-sage)]" /> Tu primer árbol
            </CardTitle>
            <CardDescription>
              Empezá con un árbol vacío e invitá a tus familiares con un enlace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => setOpen(true)}>Crear mi primer árbol</Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.map((row) => (
          <Link key={row.tree.id} href={`/arboles/${row.tree.id}`} className="group">
            <Card className="h-full transition group-hover:border-[var(--color-sage)] group-hover:shadow-md">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle>{row.tree.name}</CardTitle>
                  <Badge>
                    {row.role === "OWNER"
                      ? "Propietario"
                      : row.role === "ORGANIZER"
                        ? "Organizador"
                        : row.role === "EDITOR"
                          ? "Editor"
                          : row.role === "VIEWER"
                            ? "Lector"
                            : row.role}
                  </Badge>
                </div>
                <CardDescription>
                  {row.tree.description || "Sin descripción"}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-neutral-600">
                {row.tree._count.people} personas · {row.tree._count.members} miembros
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo árbol</DialogTitle>
            <DialogDescription>Vas a ser propietario (OWNER) de este árbol.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="tree-name">Nombre</Label>
              <Input id="tree-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tree-desc">Descripción</Label>
              <Textarea id="tree-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            {formError ? <p className="text-sm text-red-700">{formError}</p> : null}
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creando…" : "Crear"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

    </main>
  );
}
