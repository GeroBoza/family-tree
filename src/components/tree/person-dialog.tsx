"use client";

import { apiFetch } from "@/lib/api-client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TreePerson, TreeSnapshot } from "./types";
import { DateFields, birthFromPerson, type DateFieldValue } from "./date-fields";
import { PhotoUpload, type PreparedPhoto } from "./photo-upload";
import { useToast } from "@/components/ui/toast";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

const emptyForm = {
  firstName: "",
  lastName: "",
  biography: "",
  vitalStatus: "LIVING" as TreePerson["vitalStatus"],
  birth: {
    choice: "UNKNOWN" as const,
    year: null,
    month: null,
    day: null,
  } as DateFieldValue,
  death: {
    choice: "UNKNOWN" as const,
    year: null,
    month: null,
    day: null,
  } as DateFieldValue,
  endPartnerships: true,
};

function formFromPerson(person: TreePerson) {
  return {
    firstName: person.firstName,
    lastName: person.lastName,
    biography: person.biography ?? "",
    vitalStatus: person.vitalStatus,
    birth: birthFromPerson(person.birth),
    death: person.death
      ? birthFromPerson(person.death)
      : ({
          choice: "UNKNOWN",
          year: null,
          month: null,
          day: null,
        } as DateFieldValue),
    endPartnerships: true,
  };
}

export type PersonRelationInput =
  | {
      kind: "parent";
      ofPersonId: string;
      role: "FATHER" | "MOTHER";
      additionalParentIds?: Array<{ id: string; role: "FATHER" | "MOTHER" }>;
    }
  | {
      kind: "child";
      ofPersonId: string;
      role: "FATHER" | "MOTHER";
      additionalParentIds?: Array<{ id: string; role: "FATHER" | "MOTHER" }>;
    }
  | { kind: "partner"; ofPersonId: string; type: "PARTNERSHIP" | "MARRIAGE" };

async function uploadPreparedPhoto(input: {
  treeId: string;
  personId: string;
  expectedVersion: number;
  photo: PreparedPhoto;
}) {
  const init = await apiFetch(`/api/trees/${input.treeId}/uploads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contentType: input.photo.contentType,
      byteSize: input.photo.blob.size,
    }),
  });
  const started = await init.json();
  if (!init.ok) throw new Error(started.error || "No se pudo iniciar la carga");

  const put = await apiFetch(
    started.uploadPath ??
      `/api/trees/${input.treeId}/uploads/${started.uploadId}`,
    {
      method: "PUT",
      headers: { "Content-Type": input.photo.contentType },
      body: input.photo.blob,
    },
  );
  if (!put.ok) {
    const err = await put.json().catch(() => ({}));
    throw new Error(err.error || "Falló la subida de la imagen");
  }

  const confirm = await apiFetch(`/api/trees/${input.treeId}/uploads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "confirm",
      uploadId: started.uploadId,
      personId: input.personId,
      expectedVersion: input.expectedVersion,
    }),
  });
  const body = await confirm.json();
  if (!confirm.ok) throw new Error(body.error || "No se pudo confirmar la foto");
  return body.contentVersion as number | undefined;
}

export function PersonDialog({
  open,
  onOpenChange,
  mode,
  snapshot,
  personId,
  canEdit,
  relation,
  title,
  onSaved,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: "create" | "edit";
  snapshot: TreeSnapshot;
  personId: string | null;
  canEdit: boolean;
  relation?: PersonRelationInput;
  title?: string;
  onSaved: (personId?: string) => void;
  onDelete?: (personId: string) => void;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const person = useMemo(
    () =>
      mode === "edit"
        ? (snapshot.people.find((p) => p.id === personId) ?? null)
        : null,
    [snapshot.people, personId, mode],
  );

  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState<string | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<PreparedPhoto | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [linkingTree, setLinkingTree] = useState(false);

  const sessionKey =
    mode === "edit" ? `edit:${personId ?? ""}` : `create:${relation?.kind ?? "none"}:${open}`;

  if (open && formKey !== sessionKey) {
    setFormKey(sessionKey);
    setDirty(false);
    setStatus("idle");
    setError(null);
    setPendingPhoto(null);
    setForm(person ? formFromPerson(person) : emptyForm);
  }

  const parents = person
    ? snapshot.parentLinks.filter((l) => l.childId === person.id)
    : [];
  const children = person
    ? snapshot.parentLinks.filter((l) => l.parentId === person.id)
    : [];
  const partners = person
    ? snapshot.partnerships.filter(
        (p) => p.personAId === person.id || p.personBId === person.id,
      )
    : [];

  function nameOf(id: string) {
    const p = snapshot.people.find((x) => x.id === id);
    return p ? `${p.firstName} ${p.lastName}` : id;
  }

  async function save() {
    setStatus("saving");
    setError(null);

    const payload = {
      firstName: form.firstName,
      lastName: form.lastName,
      biography: form.biography || null,
      vitalStatus: form.vitalStatus,
      birth: form.birth,
      death: form.vitalStatus === "DECEASED" ? form.death : null,
      endCurrentPartnershipsOnDeath: form.endPartnerships,
      expectedVersion: snapshot.tree.contentVersion,
      ...(relation ? { relation } : {}),
    };

    try {
      if (mode === "edit") {
        if (!person) return;
        const res = await apiFetch(`/api/trees/${snapshot.tree.id}/people/${person.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "No se pudo guardar");
        setStatus("saved");
        setDirty(false);
        onSaved(person.id);
        onOpenChange(false);
        toast({
          tone: "success",
          title: "Cambios guardados",
          description: "La ficha se actualizó correctamente.",
        });
        return;
      }

      const res = await apiFetch(`/api/trees/${snapshot.tree.id}/people`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "No se pudo crear");

      const createdId = body.person.id as string;
      const createdVersion = body.contentVersion as number;

      if (pendingPhoto) {
        try {
          await uploadPreparedPhoto({
            treeId: snapshot.tree.id,
            personId: createdId,
            expectedVersion: createdVersion,
            photo: pendingPhoto,
          });
        } catch (photoError) {
          setStatus("error");
          const message =
            photoError instanceof Error
              ? `Persona creada, pero falló la foto: ${photoError.message}`
              : "Persona creada, pero falló la foto";
          setError(message);
          onSaved(createdId);
          toast({
            tone: "error",
            title: "Error al subir la foto",
            description: message,
          });
          return;
        }
      }

      setStatus("saved");
      setDirty(false);
      onSaved(createdId);
      onOpenChange(false);
      toast({
        tone: "success",
        title: "Persona creada",
        description: "Se guardó correctamente en el árbol.",
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Error al guardar";
      setStatus("error");
      setError(message);
      toast({
        tone: "error",
        title: "No se pudieron guardar los cambios",
        description: message,
      });
    }
  }

  function requestClose() {
    if (
      dirty &&
      !window.confirm("Hay cambios sin guardar. ¿Cerrar de todos modos?")
    ) {
      return;
    }
    onOpenChange(false);
  }

  if (mode === "edit" && !person) return null;

  const dialogTitle =
    title ??
    (mode === "edit"
      ? `Editar · ${person!.firstName} ${person!.lastName}`
      : "Nueva persona");

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => (v ? onOpenChange(true) : requestClose())}
    >
      <DialogContent className="sm:max-w-2xl md:bottom-auto md:top-1/2 max-md:top-auto max-md:bottom-0 max-md:translate-y-0 max-md:rounded-b-none max-md:max-h-[92vh]">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "Modificá los datos de la persona seleccionada."
              : "Completá los datos de la nueva persona."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          onChange={() => setDirty(true)}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="person-fn">Nombre</Label>
              <Input
                id="person-fn"
                value={form.firstName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, firstName: e.target.value }))
                }
                required
                disabled={mode === "edit" && !canEdit}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="person-ln">Apellido</Label>
              <Input
                id="person-ln"
                value={form.lastName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, lastName: e.target.value }))
                }
                required
                disabled={mode === "edit" && !canEdit}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="person-vs">Estado vital</Label>
            <select
              id="person-vs"
              className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-white px-3"
              value={form.vitalStatus}
              disabled={mode === "edit" && !canEdit}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  vitalStatus: e.target.value as TreePerson["vitalStatus"],
                }))
              }
            >
              <option value="LIVING">Con vida</option>
              <option value="DECEASED">Fallecida/o</option>
              <option value="UNKNOWN">Desconocido</option>
            </select>
          </div>

          <DateFields
            label="Nacimiento"
            value={form.birth}
            onChange={(birth) => setForm((f) => ({ ...f, birth }))}
          />

          {form.vitalStatus === "DECEASED" ? (
            <>
              <DateFields
                label="Fallecimiento"
                value={form.death}
                onChange={(death) => setForm((f) => ({ ...f, death }))}
              />
              {mode === "edit" ? (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.endPartnerships}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        endPartnerships: e.target.checked,
                      }))
                    }
                  />
                  Marcar parejas actuales como finalizadas por fallecimiento
                </label>
              ) : null}
            </>
          ) : null}

          {mode === "create" ? (
            <PhotoUpload
              deferred
              currentPhotoUrl={null}
              onPrepared={(photo) => {
                setPendingPhoto(photo);
                setDirty(true);
              }}
            />
          ) : null}

          {mode === "edit" && person && canEdit ? (
            <PhotoUpload
              treeId={snapshot.tree.id}
              personId={person.id}
              expectedVersion={snapshot.tree.contentVersion}
              currentPhotoUrl={person.photoUrl}
              onDone={() => onSaved(person.id)}
            />
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="person-bio">Biografía</Label>
            <Textarea
              id="person-bio"
              value={form.biography}
              disabled={mode === "edit" && !canEdit}
              onChange={(e) =>
                setForm((f) => ({ ...f, biography: e.target.value }))
              }
            />
          </div>

          {mode === "edit" && person ? (
            <section className="space-y-2 rounded-2xl border border-[var(--color-border)] p-3 text-sm">
              <h3 className="font-medium">Relaciones</h3>
              <ul className="space-y-1">
                {parents.map((l) => (
                  <li key={l.id}>
                    {l.role === "FATHER" ? "Padre" : "Madre"}:{" "}
                    {nameOf(l.parentId)}
                  </li>
                ))}
                {partners.map((p) => (
                  <li key={p.id}>
                    Pareja ({p.status}):{" "}
                    {nameOf(
                      p.personAId === person.id ? p.personBId : p.personAId,
                    )}
                  </li>
                ))}
                {children.map((l) => (
                  <li key={l.id}>Hijo/a: {nameOf(l.childId)}</li>
                ))}
                {!parents.length && !partners.length && !children.length ? (
                  <li className="text-neutral-500">
                    Sin relaciones registradas.
                  </li>
                ) : null}
              </ul>
            </section>
          ) : null}

          {mode === "edit" && person ? (
            <section className="space-y-2 rounded-2xl border border-[var(--color-border)] p-3 text-sm">
              <h3 className="font-medium">Árboles vinculados</h3>
              <p className="text-xs text-neutral-500">
                Nombre, fechas y foto se sincronizan entre árboles. La biografía
                es propia de cada uno.
              </p>
              {(person.linkedTrees?.length ?? 0) > 0 ? (
                <ul className="space-y-1">
                  {person.linkedTrees!.map((link) => (
                    <li key={`${link.treeId}:${link.personId}`}>
                      <button
                        type="button"
                        className="text-left text-[var(--color-sage-dark)] underline-offset-2 hover:underline"
                        onClick={() => {
                          onOpenChange(false);
                          router.push(
                            `/arboles/${link.treeId}?person=${encodeURIComponent(link.personId)}`,
                          );
                        }}
                      >
                        Ir a {link.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-neutral-500">
                  Esta persona aún no tiene otro árbol.
                </p>
              )}
              {canEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={linkingTree}
                  onClick={() => {
                    void (async () => {
                      setLinkingTree(true);
                      setError(null);
                      try {
                        const res = await apiFetch(
                          `/api/trees/${snapshot.tree.id}/people/${person.id}/linked-trees`,
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({}),
                          },
                        );
                        const body = await res.json();
                        if (!res.ok) {
                          throw new Error(
                            body.error || "No se pudo crear el árbol",
                          );
                        }
                        onOpenChange(false);
                        toast({
                          tone: "success",
                          title: "Árbol creado",
                          description: `Se creó “${body.tree.name}”.`,
                        });
                        router.push(
                          `/arboles/${body.tree.id}?person=${encodeURIComponent(body.person.id)}`,
                        );
                      } catch (e) {
                        const message =
                          e instanceof Error
                            ? e.message
                            : "No se pudo crear el árbol";
                        setError(message);
                        toast({
                          tone: "error",
                          title: "Error al crear el árbol",
                          description: message,
                        });
                      } finally {
                        setLinkingTree(false);
                      }
                    })();
                  }}
                >
                  {linkingTree
                    ? "Creando árbol…"
                    : "Crear árbol para esta persona"}
                </Button>
              ) : null}
            </section>
          ) : null}

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {status === "saving" ? (
            <p className="text-sm text-neutral-600">Guardando…</p>
          ) : null}
          {status === "saved" ? (
            <p className="text-sm text-[var(--color-sage-dark)]">Guardado</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {(mode === "create" || canEdit) && (
              <Button type="submit" disabled={status === "saving"}>
                {mode === "create" ? "Crear persona" : "Guardar cambios"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => requestClose()}
            >
              {mode === "edit" && !canEdit ? "Cerrar" : "Cancelar"}
            </Button>
            {mode === "edit" && canEdit && onDelete && person ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setDeleteOpen(true)}
              >
                Eliminar
              </Button>
            ) : null}
          </div>
        </form>
      </DialogContent>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a esta persona?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-neutral-600">
                <p>
                  Vas a eliminar a{" "}
                  <strong className="text-[var(--color-charcoal)]">
                    {person?.firstName} {person?.lastName}
                  </strong>{" "}
                  del árbol.
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Se borrarán sus relaciones de parentesco y pareja.</li>
                  <li>El resto de familiares se conserva.</li>
                  <li>
                    Si tiene foto, también se eliminará del almacenamiento.
                  </li>
                </ul>
                <p>Esta acción no se puede deshacer.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={cn(buttonVariants({ variant: "destructive" }))}
              onClick={() => {
                if (person && onDelete) {
                  onDelete(person.id);
                  setDeleteOpen(false);
                }
              }}
            >
              Eliminar definitivamente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
