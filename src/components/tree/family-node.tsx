"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";

export type FamilyNodeData = { label?: string };
export type FamilyFlowNode = Node<FamilyNodeData, "family">;

/** Círculo de unión parental (junction del árbol genealógico). */
function FamilyNodeComponent({}: NodeProps<FamilyFlowNode>) {
  return (
    <div
      className="h-[14px] w-[14px] rounded-full border-2 border-[var(--color-sage)] bg-[var(--color-sage-soft)] shadow-sm"
      aria-hidden
    >
      <Handle
        type="target"
        position={Position.Top}
        id="family-in"
        className="!opacity-0"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="family-out"
        className="!opacity-0"
      />
    </div>
  );
}

export const FamilyNode = memo(FamilyNodeComponent);
