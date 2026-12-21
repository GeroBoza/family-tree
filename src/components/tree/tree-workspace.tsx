"use client";

import { apiFetch } from "@/lib/api-client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Focus,
  List,
  Maximize2,
  Menu,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  Sun,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  TreeBoard,
  centerPerson,
  exportTreePng,
  fitTreeView,
} from "./tree-board";
import { PersonDialog, type PersonRelationInput } from "./person-dialog";
import type { TreeSnapshot } from "./types";
import { useSession } from "@/lib/auth/auth-client";
import { useToast } from "@/components/ui/toast";

async function fetchTree(treeId: string): Promise<TreeSnapshot> {
  const res = await apiFetch(`/api/trees/${treeId}`);
  if (!res.ok) throw new Error("No se pudo cargar el árbol");
  return res.json();
}

const PHOTO_REFRESH_BEFORE_MS = 60_000;

function photoPath(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url;
  }
}

/** Mantiene la URL firmada anterior si sigue vigente, para no redescargar S3. */
function reuseFreshPhotoUrls(
  prev: TreeSnapshot | undefined,
  next: TreeSnapshot,
): TreeSnapshot {
  if (!prev) return next;
  const previousById = new Map(prev.people.map((person) => [person.id, person]));
  let kept = false;
  const people = next.people.map((person) => {
    const old = previousById.get(person.id);
    if (!old?.photoUrl || !person.photoUrl || !old.photoExpiresAt) return person;
    if (photoPath(old.photoUrl) !== photoPath(person.photoUrl)) return person;
    const expiresAt = Date.parse(old.photoExpiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt - Date.now() < PHOTO_REFRESH_BEFORE_MS) {
      return person;
    }
    kept = true;
    return {
      ...person,
      photoUrl: old.photoUrl,
      photoExpiresAt: old.photoExpiresAt,
    };
  });
  return kept ? { ...next, people } : next;
}

type RelationDraft = {
  kind: "parent" | "child" | "partner";
  role: "FATHER" | "MOTHER";
  partnerType: "PARTNERSHIP" | "MARRIAGE";
};

export function TreeWorkspace({ treeId }: { treeId: string }) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const qc = useQueryClient();
  const router = useRouter();
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [focusedFromQuery, setFocusedFromQuery] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [personMode, setPersonMode] = useState<"create" | "edit">("edit");
  const [createRelation, setCreateRelation] = useState<PersonRelationInput | undefined>();
  const [createTitle, setCreateTitle] = useState<string | undefined>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [refreshNote, setRefreshNote] = useState<string | null>(null);
  const [relationDraft, setRelationDraft] = useState<RelationDraft | null>(null);
  const [existingPersonId, setExistingPersonId] = useState("");
  const [additionalParentIds, setAdditionalParentIds] = useState<string[]>([]);
  /** Otro progenitor opcional al agregar padre/madre. */
  const [otherParentId, setOtherParentId] = useState("");
  /** Valores iniciales al abrir el diálogo de progenitores (para detectar cambios). */
  const [initialPrimaryParentId, setInitialPrimaryParentId] = useState("");
  const [initialOtherParentId, setInitialOtherParentId] = useState("");
  const [initialPrimaryLinkId, setInitialPrimaryLinkId] = useState<string | null>(
    null,
  );
  const [initialOtherLinkId, setInitialOtherLinkId] = useState<string | null>(
    null,
  );
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteRole, setInviteRole] = useState<
    "ORGANIZER" | "EDITOR" | "VIEWER"
  >("EDITOR");
  const [actionError, setActionError] = useState<string | null>(null);
  const [boardTheme, setBoardTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const saved = window.localStorage.getItem("origenes:board-theme");
    return saved === "dark" ? "dark" : "light";
  });

  function toggleBoardTheme() {
    setBoardTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      window.localStorage.setItem("origenes:board-theme", next);
      return next;
    });
  }

  const treeQueryKey = ["tree", treeId, session?.user?.id] as const;
  const query = useQuery({
    queryKey: treeQueryKey,
    enabled: Boolean(session?.user?.id),
    queryFn: async () => {
      const next = await fetchTree(treeId);
      const prev = qc.getQueryData<TreeSnapshot>(treeQueryKey);
      return reuseFreshPhotoUrls(prev, next);
    },
    staleTime: 60_000,
    refetchInterval: () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return false;
      }
      return 120_000;
    },
  });

  const snapshot = query.data;
  const canEdit =
    snapshot?.role === "OWNER" ||
    snapshot?.role === "ORGANIZER" ||
    snapshot?.role === "EDITOR";
  const canArrange =
    snapshot?.canArrangeLayout === true ||
    snapshot?.role === "OWNER" ||
    snapshot?.role === "ORGANIZER" ||
    snapshot?.role === "EDITOR";
  const isOwner = snapshot?.role === "OWNER";
  const selectedPerson = snapshot?.people.find((p) => p.id === selectedPersonId);

  const roleLabel =
    snapshot?.role === "OWNER"
      ? "Propietario"
      : snapshot?.role === "ORGANIZER"
        ? "Organizador"
        : snapshot?.role === "EDITOR"
          ? "Editor"
          : snapshot?.role === "VIEWER"
            ? "Lector"
            : snapshot?.role;

  const invalidate = useCallback(() => {
    setRefreshNote("Actualizado");
    window.setTimeout(() => setRefreshNote(null), 1500);
    void qc.invalidateQueries({ queryKey: ["tree", treeId, session?.user?.id] });
  }, [qc, treeId, session?.user?.id]);

  useEffect(() => {
    setFocusedFromQuery(false);
  }, [treeId]);

  useEffect(() => {
    if (!snapshot || focusedFromQuery) return;
    const personParam = new URLSearchParams(window.location.search).get(
      "person",
    );
    if (!personParam) {
      setFocusedFromQuery(true);
      return;
    }
    const exists = snapshot.people.some((p) => p.id === personParam);
    if (!exists) {
      setFocusedFromQuery(true);
      return;
    }
    setSelectedPersonId(personParam);
    setFocusedFromQuery(true);
    window.setTimeout(() => centerPerson(personParam), 350);
  }, [snapshot, focusedFromQuery]);

  function openCreate(opts?: {
    relation?: PersonRelationInput;
    title?: string;
  }) {
    setPersonMode("create");
    setCreateRelation(opts?.relation);
    setCreateTitle(opts?.title);
    setPersonOpen(true);
  }

  function openEdit() {
    if (!selectedPersonId) return;
    setPersonMode("edit");
    setCreateRelation(undefined);
    setCreateTitle(undefined);
    setPersonOpen(true);
  }

  function findParentLink(
    childId: string,
    role: "FATHER" | "MOTHER",
  ): { id: string; parentId: string } | null {
    if (!snapshot) return null;
    const links = snapshot.parentLinks
      .filter((l) => l.childId === childId && l.role === role)
      .sort((a, b) => a.id.localeCompare(b.id));
    const first = links[0];
    return first ? { id: first.id, parentId: first.parentId } : null;
  }

  function openRelationChooser(draft: RelationDraft) {
    setRelationDraft(draft);
    setAdditionalParentIds([]);
    setActionError(null);

    if (draft.kind === "parent" && selectedPersonId && snapshot) {
      const father = findParentLink(selectedPersonId, "FATHER");
      const mother = findParentLink(selectedPersonId, "MOTHER");
      if (draft.role === "FATHER") {
        setExistingPersonId(father?.parentId ?? "");
        setOtherParentId(mother?.parentId ?? "");
        setInitialPrimaryParentId(father?.parentId ?? "");
        setInitialOtherParentId(mother?.parentId ?? "");
        setInitialPrimaryLinkId(father?.id ?? null);
        setInitialOtherLinkId(mother?.id ?? null);
      } else {
        setExistingPersonId(mother?.parentId ?? "");
        setOtherParentId(father?.parentId ?? "");
        setInitialPrimaryParentId(mother?.parentId ?? "");
        setInitialOtherParentId(father?.parentId ?? "");
        setInitialPrimaryLinkId(mother?.id ?? null);
        setInitialOtherLinkId(father?.id ?? null);
      }
    } else {
      setExistingPersonId("");
      setOtherParentId("");
      setInitialPrimaryParentId("");
      setInitialOtherParentId("");
      setInitialPrimaryLinkId(null);
      setInitialOtherLinkId(null);
    }

    setLinkOpen(true);
  }

  async function postParentLink(input: {
    version: number;
    parentId: string;
    childId: string;
    role: "FATHER" | "MOTHER";
  }) {
    const res = await apiFetch(`/api/trees/${treeId}/parent-links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expectedVersion: input.version,
        parentId: input.parentId,
        childId: input.childId,
        role: input.role,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Error");
    return (data.contentVersion as number) ?? input.version + 1;
  }

  async function deleteParentLink(input: {
    version: number;
    linkId: string;
  }) {
    const res = await apiFetch(`/api/trees/${treeId}/parent-links`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expectedVersion: input.version,
        linkId: input.linkId,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Error");
    return (data.contentVersion as number) ?? input.version + 1;
  }

  /** Reemplaza o crea un vínculo progenitor; no-op si no cambió. */
  async function syncParentSlot(input: {
    version: number;
    childId: string;
    role: "FATHER" | "MOTHER";
    nextParentId: string;
    initialParentId: string;
    initialLinkId: string | null;
  }) {
    let version = input.version;
    if (input.nextParentId === input.initialParentId) return version;

    if (input.initialLinkId) {
      version = await deleteParentLink({
        version,
        linkId: input.initialLinkId,
      });
    }
    if (input.nextParentId) {
      version = await postParentLink({
        version,
        parentId: input.nextParentId,
        childId: input.childId,
        role: input.role,
      });
    }
    return version;
  }

  const linkExisting = useMutation({
    mutationFn: async () => {
      if (!snapshot || !selectedPersonId || !relationDraft) {
        throw new Error("Faltan datos");
      }

      if (relationDraft.kind === "partner") {
        if (!existingPersonId) throw new Error("Elegí una persona");
        const res = await apiFetch(`/api/trees/${treeId}/partnerships`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: snapshot.tree.contentVersion,
            personId1: selectedPersonId,
            personId2: existingPersonId,
            type: relationDraft.partnerType,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error");
        return { focusId: existingPersonId, changed: true };
      }

      if (relationDraft.kind === "parent") {
        const primaryChanged = existingPersonId !== initialPrimaryParentId;
        const otherChanged = otherParentId !== initialOtherParentId;
        if (!primaryChanged && !otherChanged) {
          return { focusId: selectedPersonId, changed: false };
        }
        if (
          existingPersonId &&
          otherParentId &&
          existingPersonId === otherParentId
        ) {
          throw new Error("Padre y madre deben ser personas distintas.");
        }

        const otherRole =
          relationDraft.role === "FATHER" ? "MOTHER" : "FATHER";
        let version = snapshot.tree.contentVersion;
        version = await syncParentSlot({
          version,
          childId: selectedPersonId,
          role: relationDraft.role,
          nextParentId: existingPersonId,
          initialParentId: initialPrimaryParentId,
          initialLinkId: initialPrimaryLinkId,
        });
        version = await syncParentSlot({
          version,
          childId: selectedPersonId,
          role: otherRole,
          nextParentId: otherParentId,
          initialParentId: initialOtherParentId,
          initialLinkId: initialOtherLinkId,
        });
        void version;
        return {
          focusId: existingPersonId || otherParentId || selectedPersonId,
          changed: true,
        };
      }

      // child
      if (!existingPersonId) throw new Error("Elegí una persona");
      const res = await apiFetch(`/api/trees/${treeId}/parent-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedVersion: snapshot.tree.contentVersion,
          parentId: selectedPersonId,
          childId: existingPersonId,
          role: relationDraft.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error");
      return { focusId: existingPersonId, changed: true };
    },
    onSuccess: ({ focusId, changed }) => {
      setLinkOpen(false);
      setActionError(null);
      if (changed) {
        invalidate();
        setSelectedPersonId(focusId);
        window.setTimeout(() => centerPerson(focusId), 400);
      }
    },
    onError: (e: Error) => setActionError(e.message),
  });

  const parentAssignmentsChanged =
    relationDraft?.kind === "parent" &&
    (existingPersonId !== initialPrimaryParentId ||
      otherParentId !== initialOtherParentId);

  const deletePerson = useMutation({
    mutationFn: async (personId: string) => {
      if (!snapshot) throw new Error("Sin árbol");
      const res = await apiFetch(`/api/trees/${treeId}/people/${personId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: snapshot.tree.contentVersion }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error");
      return data as {
        contentVersion: number;
        photoDeleted?: boolean;
      };
    },
    onSuccess: (data) => {
      setPersonOpen(false);
      setSelectedPersonId(null);
      invalidate();
      toast({
        tone: "success",
        title: "Persona eliminada",
        description: data.photoDeleted
          ? "También se eliminó su foto de S3."
          : "Se eliminó del árbol.",
      });
    },
    onError: (e: Error) => {
      toast({
        tone: "error",
        title: "No se pudo eliminar",
        description: e.message,
      });
    },
  });

  const filteredPeople = useMemo(() => {
    if (!snapshot) return [];
    const q = search.trim().toLowerCase();
    if (!q) return snapshot.people;
    return snapshot.people.filter((p) =>
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(q),
    );
  }, [snapshot, search]);

  async function exportPng() {
    try {
      const dataUrl = await exportTreePng(
        boardTheme === "dark" ? "#1c1f1d" : "#e7eee8",
      );
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${snapshot?.tree.name || "arbol"}.png`;
      a.click();
      toast({
        tone: "success",
        title: "PNG exportado",
        description: "La imagen del árbol se descargó correctamente.",
      });
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "No se pudo exportar el PNG";
      setActionError(message);
      toast({
        tone: "error",
        title: "Error al exportar PNG",
        description: message,
      });
    }
  }

  async function createInvite() {
    const res = await apiFetch(`/api/trees/${treeId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: inviteRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionError(data.error || "No se pudo crear la invitación");
      return;
    }
    setInviteUrl(data.url);
    setInviteCopied(false);
  }

  async function copyInviteLink() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteCopied(true);
      toast({
        tone: "success",
        title: "Enlace copiado",
        description: "Ya podés pegarlo y compartirlo.",
        durationMs: 2500,
      });
      window.setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      toast({
        tone: "error",
        title: "No se pudo copiar",
        description: "Seleccioná el enlace y copialo manualmente.",
      });
    }
  }

  const sideNav = snapshot ? (
    <nav
      className="flex min-h-full flex-col gap-3 p-3 text-sm"
      aria-label="Acciones del árbol"
    >
      <div>
        <p className="font-[family-name:var(--font-display)] text-lg leading-tight">
          {snapshot.tree.name}
        </p>
        <Badge className="mt-1">{roleLabel}</Badge>
        {canArrange ? (
          <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
            Podés arrastrar personas para acomodar el árbol. Los cambios se
            guardan para todos.
          </p>
        ) : null}
      </div>
      <Button variant="outline" size="sm" asChild>
        <Link href="/dashboard">
          <ArrowLeft /> Dashboard
        </Link>
      </Button>
      <div className="space-y-1">
        <Label htmlFor="search">Buscar</Label>
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-neutral-400" />
          <Input
            id="search"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nombre o apellido"
          />
        </div>
      </div>

      {selectedPerson ? (
        <p className="rounded-2xl bg-[var(--color-sage-soft)] px-3 py-2 text-xs">
          Seleccionada:{" "}
          <strong>
            {selectedPerson.firstName} {selectedPerson.lastName}
          </strong>
        </p>
      ) : (
        <p className="text-xs text-neutral-500">
          Tocá una persona en el árbol para seleccionarla.
        </p>
      )}

      <Button
        size="sm"
        disabled={!canEdit}
        onClick={() => openCreate({ title: "Nueva persona" })}
      >
        <Plus /> Crear persona
      </Button>
      <Button
        size="sm"
        variant="secondary"
        disabled={!selectedPersonId}
        onClick={openEdit}
      >
        <Pencil /> Editar persona
      </Button>

      <div className="space-y-1 rounded-2xl border border-[var(--color-border)] p-2">
        <p className="text-xs text-neutral-500">
          {selectedPersonId
            ? "Parentesco sobre la persona seleccionada"
            : "Seleccioná una persona para habilitar parentesco"}
        </p>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          disabled={!canEdit || !selectedPersonId}
          onClick={() =>
            openRelationChooser({
              kind: "parent",
              role: "FATHER",
              partnerType: "PARTNERSHIP",
            })
          }
        >
          <UserPlus /> Agregar padre
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          disabled={!canEdit || !selectedPersonId}
          onClick={() =>
            openRelationChooser({
              kind: "parent",
              role: "MOTHER",
              partnerType: "PARTNERSHIP",
            })
          }
        >
          <UserPlus /> Agregar madre
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          disabled={!canEdit || !selectedPersonId}
          onClick={() =>
            openRelationChooser({
              kind: "partner",
              role: "MOTHER",
              partnerType: "PARTNERSHIP",
            })
          }
        >
          <Users /> Agregar pareja
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          disabled={!canEdit || !selectedPersonId}
          onClick={() =>
            openRelationChooser({
              kind: "child",
              role: "MOTHER",
              partnerType: "PARTNERSHIP",
            })
          }
        >
          <UserPlus /> Agregar hijo/a
        </Button>
      </div>
      <Button size="sm" variant="outline" onClick={toggleBoardTheme}>
        {boardTheme === "light" ? <Moon /> : <Sun />}
        {boardTheme === "light" ? "Modo oscuro" : "Modo claro"}
      </Button>
      <Button size="sm" variant="outline" onClick={() => fitTreeView()}>
        <Maximize2 /> Encuadrar todo
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!selectedPersonId}
        onClick={() => selectedPersonId && centerPerson(selectedPersonId)}
      >
        <Focus /> Centrar selección
      </Button>
      <Button size="sm" variant="outline" onClick={() => setListOpen(true)}>
        <List /> Vista lista
      </Button>
      {isOwner ? (
        <>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setInviteOpen(true)}
          >
            <Share2 /> Invitaciones
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings /> Configuración
          </Button>
        </>
      ) : null}
      <Button size="sm" variant="outline" onClick={() => void exportPng()}>
        Exportar PNG
      </Button>
      <p className="mt-auto text-[11px] leading-relaxed text-neutral-500">
        Línea continua: filiación. Línea sage: pareja. Guiones: pareja
        finalizada.
      </p>
      {refreshNote ? (
        <p
          className="text-xs text-[var(--color-sage-dark)]"
          aria-live="polite"
        >
          {refreshNote}
        </p>
      ) : null}
      {query.isFetching ? (
        <p className="text-xs text-neutral-500" aria-live="polite">
          Sincronizando…
        </p>
      ) : null}
    </nav>
  ) : null;

  if (query.isLoading || !session?.user) {
    return <p className="p-8">Cargando árbol…</p>;
  }
  if (query.error || !snapshot || !session?.user) {
    return (
      <div className="p-8">
        <p className="text-red-700">No se pudo abrir el árbol.</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard">Volver</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="relative flex h-[calc(100dvh-3.5rem)] w-full overflow-hidden">
      <aside className="tree-chrome scrollbar-hidden hidden h-full w-64 shrink-0 overflow-y-auto border-r md:block">
        {sideNav}
      </aside>

      <div className="relative flex-1">
        <div className="absolute left-3 top-3 z-10 flex gap-2 md:hidden">
          <Button
            size="icon"
            className="border border-[rgba(31,42,34,0.18)] bg-white text-[var(--color-charcoal)] shadow-md hover:bg-[#f3f7f4]"
            variant="secondary"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu />
            <span className="sr-only">Menú</span>
          </Button>
          <Button
            size="icon"
            className="border border-[rgba(31,42,34,0.18)] bg-white text-[var(--color-charcoal)] shadow-md hover:bg-[#f3f7f4]"
            variant="secondary"
            onClick={toggleBoardTheme}
            aria-label={
              boardTheme === "light"
                ? "Cambiar a modo oscuro"
                : "Cambiar a modo claro"
            }
          >
            {boardTheme === "light" ? <Moon /> : <Sun />}
          </Button>
        </div>
        <div className="absolute right-3 top-3 z-10 hidden md:block">
          <Button
            size="sm"
            className="border border-[rgba(31,42,34,0.18)] bg-white text-[var(--color-charcoal)] shadow-md hover:bg-[#f3f7f4]"
            variant="secondary"
            onClick={toggleBoardTheme}
            aria-label={
              boardTheme === "light"
                ? "Cambiar a modo oscuro"
                : "Cambiar a modo claro"
            }
          >
            {boardTheme === "light" ? <Moon /> : <Sun />}
            {boardTheme === "light" ? "Oscuro" : "Claro"}
          </Button>
        </div>
        <TreeBoard
          snapshot={snapshot}
          selectedPersonId={selectedPersonId}
          userId={session.user.id}
          boardTheme={boardTheme}
          onSelectPerson={(id) => {
            setSelectedPersonId(id);
          }}
          onOpenLinkedTree={(link) => {
            router.push(
              `/arboles/${link.treeId}?person=${encodeURIComponent(link.personId)}`,
            );
          }}
          onLayoutSaved={(update) => {
            qc.setQueryData<TreeSnapshot>(["tree", treeId, session?.user?.id], (current) => {
              if (!current) return current;
              return {
                ...current,
                tree: {
                  ...current.tree,
                  contentVersion: update.contentVersion,
                },
                layout: {
                  ...current.layout,
                  nodes: current.layout.nodes.map((node) =>
                    node.id === update.nodeId
                      ? { ...node, x: update.x, y: update.y }
                      : node,
                  ),
                },
              };
            });
          }}
        />
      </div>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="scrollbar-hidden overflow-y-auto p-0">
          <SheetTitle className="sr-only">Menú del árbol</SheetTitle>
          {sideNav}
        </SheetContent>
      </Sheet>

      <PersonDialog
        open={personOpen}
        onOpenChange={setPersonOpen}
        mode={personMode}
        snapshot={snapshot}
        personId={selectedPersonId}
        canEdit={!!canEdit}
        relation={personMode === "create" ? createRelation : undefined}
        title={createTitle}
        onSaved={(id) => {
          invalidate();
          if (id) {
            setSelectedPersonId(id);
            window.setTimeout(() => centerPerson(id), 400);
          }
        }}
        onDelete={(id) => deletePerson.mutate(id)}
      />

      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Personas</DialogTitle>
            <DialogDescription>
              Elegí una persona para seleccionarla en el árbol.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
            {filteredPeople.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="w-full rounded-xl px-3 py-2 text-left hover:bg-[var(--color-sage-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-sage)]"
                  onClick={() => {
                    setSelectedPersonId(p.id);
                    setListOpen(false);
                    centerPerson(p.id);
                  }}
                >
                  {p.firstName} {p.lastName}
                  {p.vitalStatus === "DECEASED" ? " · fallecida/o" : ""}
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {relationDraft?.kind === "partner"
                ? "Agregar pareja"
                : relationDraft?.kind === "child"
                  ? "Agregar hijo/a"
                  : relationDraft?.role === "FATHER"
                    ? "Asignar padre"
                    : "Asignar madre"}
            </DialogTitle>
            <DialogDescription>
              {relationDraft?.kind === "parent"
                ? "Si ya hay padre o madre, aparecen preseleccionados. Solo se guarda si cambiás algo."
                : "Creá una persona nueva con el formulario completo o vinculá una existente."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Button
              onClick={() => {
                if (!selectedPersonId || !relationDraft) return;
                setLinkOpen(false);
                const otherRole =
                  relationDraft.role === "FATHER" ? "MOTHER" : "FATHER";
                // Solo vincular el otro al crear si aún no estaba (evitar duplicado).
                const linkOtherOnCreate =
                  relationDraft.kind === "parent" &&
                  Boolean(otherParentId) &&
                  otherParentId !== initialOtherParentId &&
                  !initialOtherParentId;
                const relation: PersonRelationInput =
                  relationDraft.kind === "partner"
                    ? {
                        kind: "partner",
                        ofPersonId: selectedPersonId,
                        type: relationDraft.partnerType,
                      }
                    : relationDraft.kind === "parent"
                      ? {
                          kind: "parent",
                          ofPersonId: selectedPersonId,
                          role: relationDraft.role,
                          additionalParentIds: linkOtherOnCreate
                            ? [{ id: otherParentId, role: otherRole }]
                            : undefined,
                        }
                      : {
                          kind: "child",
                          ofPersonId: selectedPersonId,
                          role: relationDraft.role,
                          additionalParentIds: additionalParentIds.map(
                            (id) => ({
                              id,
                              role: "FATHER" as const,
                            }),
                          ),
                        };
                openCreate({
                  relation,
                  title:
                    relationDraft.kind === "partner"
                      ? "Nueva pareja"
                      : relationDraft.kind === "child"
                        ? "Nuevo hijo/a"
                        : relationDraft.role === "FATHER"
                          ? "Nuevo padre"
                          : "Nueva madre",
                });
              }}
            >
              Crear persona nueva
            </Button>

            <div className="space-y-1">
              <Label htmlFor="existing-person">
                {relationDraft?.kind === "parent"
                  ? relationDraft.role === "FATHER"
                    ? "Padre (existente)"
                    : "Madre (existente)"
                  : "O elegir existente"}
              </Label>
              <select
                id="existing-person"
                className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-white px-3"
                value={existingPersonId}
                onChange={(e) => setExistingPersonId(e.target.value)}
              >
                <option value="">Seleccionar…</option>
                {snapshot.people
                  .filter(
                    (p) =>
                      p.id !== selectedPersonId && p.id !== otherParentId,
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName}
                    </option>
                  ))}
              </select>
            </div>

            {relationDraft?.kind === "parent" ? (
              <div className="space-y-1">
                <Label htmlFor="other-parent">
                  {relationDraft.role === "FATHER"
                    ? "Madre (opcional)"
                    : "Padre (opcional)"}
                </Label>
                <select
                  id="other-parent"
                  className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-white px-3"
                  value={otherParentId}
                  onChange={(e) => setOtherParentId(e.target.value)}
                >
                  <option value="">Ninguno…</option>
                  {snapshot.people
                    .filter(
                      (p) =>
                        p.id !== selectedPersonId &&
                        p.id !== existingPersonId,
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName}
                      </option>
                    ))}
                </select>
                <p className="text-xs text-neutral-500">
                  Autocompletado si ya existe. Vaciar el selector quita ese
                  vínculo.
                </p>
              </div>
            ) : null}

            {relationDraft?.kind === "child" ? (
              <div className="space-y-1">
                <Label htmlFor="extra-parents">
                  Progenitores adicionales (solo al crear persona nueva)
                </Label>
                <select
                  id="extra-parents"
                  multiple
                  className="min-h-24 w-full rounded-2xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                  value={additionalParentIds}
                  onChange={(e) =>
                    setAdditionalParentIds(
                      Array.from(e.target.selectedOptions).map((o) => o.value),
                    )
                  }
                >
                  {snapshot.people
                    .filter((p) => p.id !== selectedPersonId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName}
                      </option>
                    ))}
                </select>
              </div>
            ) : null}

            {actionError ? (
              <p className="text-sm text-red-700">{actionError}</p>
            ) : null}
            <Button
              variant="outline"
              disabled={
                linkExisting.isPending ||
                (relationDraft?.kind === "parent"
                  ? !parentAssignmentsChanged
                  : !existingPersonId)
              }
              onClick={() => linkExisting.mutate()}
            >
              {linkExisting.isPending
                ? "Guardando…"
                : relationDraft?.kind === "parent"
                  ? parentAssignmentsChanged
                    ? "Guardar cambios"
                    : "Sin cambios"
                  : "Vincular persona existente"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) setInviteCopied(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invitaciones</DialogTitle>
            <DialogDescription>
              Enlace reutilizable (7 días). No expone personas ni fotos antes de
              aceptar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="inv-role">Rol</Label>
            <select
              id="inv-role"
              className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-white px-3"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(
                  e.target.value as "ORGANIZER" | "EDITOR" | "VIEWER",
                )
              }
            >
              <option value="ORGANIZER">Organizador</option>
              <option value="EDITOR">Editor (edita y mueve)</option>
              <option value="VIEWER">Lector</option>
            </select>
            <Button onClick={() => void createInvite()}>Crear enlace</Button>
            {inviteUrl ? (
              <div className="space-y-2">
                <Input readOnly value={inviteUrl} />
                <Button
                  variant="outline"
                  className="cursor-pointer transition-transform active:scale-[0.98]"
                  onClick={() => void copyInviteLink()}
                >
                  {inviteCopied ? "¡Copiado!" : "Copiar"}
                </Button>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configuración del árbol</DialogTitle>
          </DialogHeader>
          <SettingsForm
            treeId={treeId}
            name={snapshot.tree.name}
            description={snapshot.tree.description}
            peopleCount={snapshot.people.length}
            contentVersion={snapshot.tree.contentVersion}
            canArrange={!!canArrange}
            isOwner={isOwner}
            onDone={invalidate}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SettingsForm({
  treeId,
  name,
  description,
  peopleCount,
  contentVersion,
  canArrange,
  isOwner,
  onDone,
}: {
  treeId: string;
  name: string;
  description: string | null;
  peopleCount: number;
  contentVersion: number;
  canArrange: boolean;
  isOwner: boolean;
  onDone: () => void;
}) {
  const router = useRouter();
  const [n, setN] = useState(name);
  const [d, setD] = useState(description ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor="set-name">Nombre</Label>
        <Input id="set-name" value={n} onChange={(e) => setN(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="set-desc">Descripción</Label>
        <Input id="set-desc" value={d} onChange={(e) => setD(e.target.value)} />
      </div>
      <Button
        onClick={async () => {
          const res = await apiFetch(`/api/trees/${treeId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: n, description: d || null }),
          });
          const body = await res.json();
          if (!res.ok) setMsg(body.error);
          else {
            setMsg("Guardado");
            onDone();
          }
        }}
      >
        Guardar
      </Button>
      {canArrange ? (
        <div className="rounded-2xl border border-[var(--color-border)] p-3 text-sm">
          <p className="font-medium">Disposición del árbol</p>
          <p className="mt-1 text-neutral-600">
            Vuelve al layout automático y borra las posiciones guardadas.
          </p>
          <Button
            className="mt-3"
            variant="outline"
            disabled={resetting}
            onClick={async () => {
              if (
                !window.confirm(
                  "¿Restablecer la disposición automática del árbol?",
                )
              )
                return;
              setResetting(true);
              try {
                const res = await apiFetch(`/api/trees/${treeId}/layout`, {
                  method: "DELETE",
                  body: JSON.stringify({ expectedVersion: contentVersion }),
                });
                const body = await res.json().catch(() => ({}));
                if (!res.ok) setMsg(body.error || "No se pudo restablecer");
                else {
                  setMsg("Disposición restablecida");
                  onDone();
                }
              } finally {
                setResetting(false);
              }
            }}
          >
            {resetting ? "Restableciendo…" : "Restablecer disposición"}
          </Button>
        </div>
      ) : null}
      {isOwner ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm">
          <p className="font-medium text-red-800">Eliminar árbol</p>
          <p className="mt-1 text-red-700">
            Se eliminarán permanentemente {peopleCount} personas, todas las
            relaciones, membresías e invitaciones de este árbol.
          </p>
          <Button
            className="mt-3"
            variant="destructive"
            onClick={async () => {
              if (
                !window.confirm(
                  "¿Eliminar definitivamente este árbol y todo su contenido?",
                )
              )
                return;
              const res = await apiFetch(`/api/trees/${treeId}`, {
                method: "DELETE",
              });
              if (res.ok) router.push("/dashboard");
            }}
          >
            Eliminar definitivamente
          </Button>
        </div>
      ) : null}
      {msg ? <p className="text-sm">{msg}</p> : null}
    </div>
  );
}
