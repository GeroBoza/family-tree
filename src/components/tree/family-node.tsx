"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";

export type FamilyNodeData = { label?: string; movable?: boolean };
export type FamilyFlowNode = Node<FamilyNodeData, "family">;

/** Círculo de unión parental. Se arrastra para mover el codo de las aristas. */
function FamilyNodeComponent({ data }: NodeProps<FamilyFlowNode>) {
  const movable = data.movable !== false;
  return (
    <div
      title={movable ? "Arrastrá para mover la unión" : undefined}
      aria-label="Punto de unión"
      className={`relative h-4 w-4 ${movable ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <span className="absolute -inset-3 rounded-full" />
      <span className="absolute inset-0 rounded-full border-2 border-[var(--color-sage)] bg-[var(--color-sage-soft)] shadow-sm" />
      <Handle
        type="target"
        position={Position.Top}
        id="family-in"
        className="!opacity-0"
        style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="family-out"
        className="!opacity-0"
        style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}
      />
    </div>
  );
}

export const FamilyNode = memo(FamilyNodeComponent);
