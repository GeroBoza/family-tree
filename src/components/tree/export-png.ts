import { toPng } from "html-to-image";
import {
  getNodesBounds,
  getViewportForBounds,
  type Node,
} from "@xyflow/react";

const MAX_SIDE = 3600;
const MIN_SIDE = 640;
const PADDING = 0.12;

const UNSAFE_COLOR_FN =
  /oklch\([^)]*\)|oklab\([^)]*\)|\blab\([^)]*\)|\blch\([^)]*\)|color-mix\([^)]*\)|light-dark\([^)]*\)/gi;

type StyleBackup = { el: HTMLElement | SVGElement; cssText: string };
type SheetBackup = { el: HTMLStyleElement; text: string };

function exportFilter(node: HTMLElement): boolean {
  if (!(node instanceof HTMLElement)) return true;
  const cls = node.classList;
  if (!cls) return true;
  return !(
    cls.contains("react-flow__panel") ||
    cls.contains("react-flow__controls") ||
    cls.contains("react-flow__minimap") ||
    cls.contains("react-flow__attribution")
  );
}

function sizeForBounds(bounds: { width: number; height: number }) {
  const width = Math.min(
    MAX_SIDE,
    Math.max(MIN_SIDE, Math.ceil(bounds.width + 120)),
  );
  const height = Math.min(
    MAX_SIDE,
    Math.max(MIN_SIDE, Math.ceil(bounds.height + 120)),
  );
  return { width, height };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
    reader.onloadend = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

/**
 * Convierte <img> remotas (S3 firmado) a data URLs en el DOM vivo.
 * html-to-image con cacheBust rompe firmas; además re-fetch falla sin CORS.
 * Con data URLs el embed no vuelve a pedir S3.
 */
async function materializeRemoteImages(
  root: HTMLElement,
): Promise<() => void> {
  const images = [...root.querySelectorAll("img")];
  const restores: Array<() => void> = [];

  await Promise.all(
    images.map(async (img) => {
      const original = img.currentSrc || img.src;
      if (!original || original.startsWith("data:")) return;

      try {
        const res = await fetch(original, {
          mode: "cors",
          credentials: "omit",
          // Evita respuesta cacheada sin CORS (img sin crossOrigin previo).
          cache: "reload",
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const dataUrl = await blobToDataUrl(await res.blob());
        const prevSrc = img.getAttribute("src");
        const prevCross = img.getAttribute("crossorigin");
        img.removeAttribute("crossorigin");
        img.src = dataUrl;
        restores.push(() => {
          if (prevSrc != null) img.setAttribute("src", prevSrc);
          else img.removeAttribute("src");
          if (prevCross != null) img.setAttribute("crossorigin", prevCross);
          else img.removeAttribute("crossorigin");
        });
      } catch (error) {
        console.warn("[export-png] No se pudo embeber foto:", original, error);
      }
    }),
  );

  return () => {
    for (const restore of restores) restore();
  };
}

/**
 * html-to-image (1.11) no tiene onclone y falla con oklch/lab de Tailwind v4.
 * Inlinamos rgb computado y sanitizamos <style> solo durante la captura.
 */
async function withExportSafeStyles<T>(
  root: HTMLElement,
  run: () => Promise<T>,
): Promise<T> {
  const styleBackups: StyleBackup[] = [];
  const sheetBackups: SheetBackup[] = [];

  const elements = [root, ...root.querySelectorAll("*")];
  for (const el of elements) {
    if (!(el instanceof HTMLElement) && !(el instanceof SVGElement)) continue;
    styleBackups.push({ el, cssText: el.style.cssText });
    const cs = getComputedStyle(el);
    if (el instanceof HTMLElement) {
      el.style.color = cs.color;
      el.style.backgroundColor = cs.backgroundColor;
      el.style.borderColor = cs.borderColor;
      el.style.borderTopColor = cs.borderTopColor;
      el.style.borderRightColor = cs.borderRightColor;
      el.style.borderBottomColor = cs.borderBottomColor;
      el.style.borderLeftColor = cs.borderLeftColor;
      el.style.outlineColor = cs.outlineColor;
      el.style.boxShadow = cs.boxShadow;
      el.style.opacity = cs.opacity;
      el.style.textDecorationColor = cs.textDecorationColor;
    } else {
      if (cs.fill && cs.fill !== "none") el.style.fill = cs.fill;
      if (cs.stroke && cs.stroke !== "none") el.style.stroke = cs.stroke;
      el.style.opacity = cs.opacity;
    }
  }

  document.querySelectorAll("style").forEach((style) => {
    const text = style.textContent ?? "";
    if (!UNSAFE_COLOR_FN.test(text)) {
      UNSAFE_COLOR_FN.lastIndex = 0;
      return;
    }
    UNSAFE_COLOR_FN.lastIndex = 0;
    sheetBackups.push({ el: style, text });
    style.textContent = text.replace(UNSAFE_COLOR_FN, "#737373");
  });

  try {
    return await run();
  } finally {
    for (const backup of styleBackups) {
      backup.el.style.cssText = backup.cssText;
    }
    for (const backup of sheetBackups) {
      backup.el.textContent = backup.text;
    }
  }
}

export async function captureReactFlowPng(input: {
  nodes: Node[];
  backgroundColor: string;
}): Promise<string> {
  const viewport = document.querySelector(
    ".react-flow__viewport",
  ) as HTMLElement | null;
  if (!viewport) {
    throw new Error("No se encontró el lienzo del árbol.");
  }

  const bounds = getNodesBounds(input.nodes);
  if (!Number.isFinite(bounds.width) || bounds.width <= 0) {
    throw new Error("El árbol no tiene nodos para exportar.");
  }

  const { width, height } = sizeForBounds(bounds);
  const view = getViewportForBounds(
    bounds,
    width,
    height,
    0.35,
    1.4,
    PADDING,
  );

  const restoreImages = await materializeRemoteImages(viewport);

  try {
    return await withExportSafeStyles(viewport, () =>
      toPng(viewport, {
        // Nunca cacheBust: las URLs firmadas de S3 invalidan la firma con query extra.
        cacheBust: false,
        includeQueryParams: true,
        pixelRatio: 2,
        backgroundColor: input.backgroundColor,
        width,
        height,
        style: {
          width: `${width}px`,
          height: `${height}px`,
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
        },
        filter: (node) => exportFilter(node),
        fetchRequestInit: {
          mode: "cors",
          credentials: "omit",
        },
      }),
    );
  } finally {
    restoreImages();
  }
}
