"use client";

import { apiFetch } from "@/lib/api-client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export type PreparedPhoto = {
  blob: Blob;
  contentType: "image/jpeg";
};

/**
 * Previsualización + recorte cuadrado centrado en canvas antes de subir a S3.
 * En modo deferred solo prepara el archivo para subirlo después de crear la persona.
 */
export function PhotoUpload({
  treeId,
  personId,
  expectedVersion,
  currentPhotoUrl,
  deferred = false,
  onDone,
  onPrepared,
}: {
  treeId?: string;
  personId?: string;
  expectedVersion?: number;
  currentPhotoUrl?: string | null;
  deferred?: boolean;
  onDone?: () => void;
  onPrepared?: (photo: PreparedPhoto | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Solo JPEG, PNG o WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Máximo 5 MB.");
      return;
    }

    const img = await createImageBitmap(file);
    const side = Math.min(img.width, img.height);
    const size = Math.min(side, 1024);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    const out: Blob | null = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!out) return;
    setBlob(out);
    const url = URL.createObjectURL(out);
    setPreview(url);
    if (deferred) {
      onPrepared?.({ blob: out, contentType: "image/jpeg" });
    }
  }

  async function upload() {
    if (!blob || !treeId || !personId || expectedVersion == null || !onDone) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const init = await apiFetch(`/api/trees/${treeId}/uploads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentType: "image/jpeg",
          byteSize: blob.size,
        }),
      });
      const started = await init.json();
      if (!init.ok) throw new Error(started.error || "No se pudo iniciar la carga");

      const put = await apiFetch(
        started.uploadPath ?? `/api/trees/${treeId}/uploads/${started.uploadId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "image/jpeg" },
          body: blob,
        },
      );
      if (!put.ok) {
        const err = await put.json().catch(() => ({}));
        throw new Error(err.error || "Falló la subida de la imagen");
      }

      const confirm = await apiFetch(`/api/trees/${treeId}/uploads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          uploadId: started.uploadId,
          personId,
          expectedVersion,
        }),
      });
      const body = await confirm.json();
      if (!confirm.ok) throw new Error(body.error || "No se pudo confirmar");
      onDone();
      setPreview(null);
      setBlob(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de carga");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-2xl border border-[var(--color-border)] p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Fotografía</p>
          <p className="text-xs text-neutral-500">
            {deferred
              ? "Opcional. Se sube al crear la persona."
              : "JPEG, PNG o WebP · máx. 5 MB"}
          </p>
        </div>
        {(preview || currentPhotoUrl) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview ?? currentPhotoUrl ?? undefined}
            alt="Vista previa"
            className="h-16 w-16 rounded-full object-cover"
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => inputRef.current?.click()}
        >
          {preview || currentPhotoUrl ? "Cambiar foto" : "Elegir foto"}
        </Button>
        {deferred && preview ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setPreview(null);
              setBlob(null);
              onPrepared?.(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
          >
            Quitar
          </Button>
        ) : null}
        {!deferred ? (
          <Button
            type="button"
            size="sm"
            disabled={!blob || busy}
            onClick={() => void upload()}
          >
            {busy ? "Subiendo…" : "Subir foto"}
          </Button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
        }}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}