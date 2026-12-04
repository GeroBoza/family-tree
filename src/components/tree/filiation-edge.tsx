"use client";

import { memo } from "react";
import { BaseEdge, type Edge, type EdgeProps } from "@xyflow/react";

export type FiliationEdge = Edge<{ rail?: "parent" | "child" }, "filiation">;

/**
 * Árbol genealógico clásico (H / “union + bus”):
 * - parent → hub: baja y se une en la barra horizontal de la unión.
 * - hub → child: un tronco vertical compartido, barra de hermanos, y caída a cada hijo.
 * Como todas las aristas salen del mismo hub con la misma Y de bus, el tronco se ve único.
 */
function FiliationEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  data,
  markerEnd,
}: EdgeProps<FiliationEdge>) {
  const rail = data?.rail ?? "child";
  let path: string;

  if (rail === "parent") {
    // Progenitores → círculo de unión.
    // Si el círculo está debajo, baja en vertical y entra en horizontal.
    // Si quedó arriba de la persona, sale en horizontal y sube junto al círculo,
    // para no atravesar la ficha.
    if (Math.abs(sourceX - targetX) < 0.5) {
      path = `M ${sourceX},${sourceY} L ${targetX},${targetY}`;
    } else if (targetY < sourceY - 4) {
      path = `M ${sourceX},${sourceY} L ${targetX},${sourceY} L ${targetX},${targetY}`;
    } else {
      path = `M ${sourceX},${sourceY} L ${sourceX},${targetY} L ${targetX},${targetY}`;
    }
  } else {
    // Hub → hijos: tronco + bus de hermanos + caída.
    const span = targetY - sourceY;
    if (span <= 4) {
      path = `M ${sourceX},${sourceY} L ${targetX},${targetY}`;
    } else {
      // Barra de hermanos cerca de los hijos, dejando tronco visible desde el hub.
      const busY = sourceY + span * 0.62;
      if (Math.abs(sourceX - targetX) < 0.5) {
        path = `M ${sourceX},${sourceY} L ${targetX},${targetY}`;
      } else {
        path = `M ${sourceX},${sourceY} L ${sourceX},${busY} L ${targetX},${busY} L ${targetX},${targetY}`;
      }
    }
  }

  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />;
}

export const FiliationEdge = memo(FiliationEdgeComponent);
