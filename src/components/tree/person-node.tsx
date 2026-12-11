"use client";

import { memo, useState } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { GitBranch } from "lucide-react";
import { getInitials } from "@/lib/utils";
import { cn } from "@/lib/utils";

export type LinkedTreeRef = {
  treeId: string;
  name: string;
  personId: string;
};

export type PersonNodeData = {
  personId: string;
  firstName: string;
  lastName: string;
  dateSummary: string | null;
  photoUrl: string | null;
  vitalStatus: "LIVING" | "DECEASED" | "UNKNOWN";
  selected: boolean;
  linkedTrees?: LinkedTreeRef[];
  onOpenLinkedTree?: (link: LinkedTreeRef) => void;
};

export type PersonFlowNode = Node<PersonNodeData, "person">;

/** Altura del centro del avatar (borde superior del nodo → centro del círculo). */
const AVATAR_CENTER_TOP = 110;

function PersonNodeComponent({ data }: NodeProps<PersonFlowNode>) {
  const deceased = data.vitalStatus === "DECEASED";
  const links = data.linkedTrees ?? [];
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={cn(
        "relative flex w-[200px] flex-col items-center rounded-3xl py-2.5 transition",
        data.selected &&
          "ring-2 ring-[var(--color-sage)] ring-offset-2 ring-offset-[var(--xy-background-color,#f7f3ea)]",
      )}
    >
      <Handle type="target" position={Position.Top} id="family-in" className="!opacity-0" />
      {/* Parejas: conexión horizontal a la altura del avatar */}
      <Handle
        type="target"
        position={Position.Left}
        id="partner-left"
        className="!opacity-0"
        style={{ top: AVATAR_CENTER_TOP }}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="partner-right"
        className="!opacity-0"
        style={{ top: AVATAR_CENTER_TOP }}
      />
      <div
        className={cn(
          "relative flex h-[200px] w-[200px] items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[var(--color-sage-soft)] text-4xl font-semibold shadow-md",
          deceased && "grayscale",
        )}
        aria-label={
          deceased
            ? `${data.firstName} ${data.lastName}, fallecida/o`
            : `${data.firstName} ${data.lastName}`
        }
      >
        {data.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.photoUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          getInitials(data.firstName, data.lastName)
        )}
        {deceased ? <span className="sr-only">Fallecida/o</span> : null}
      </div>

      {links.length > 0 ? (
        <div className="absolute right-3 top-3 z-10">
          <button
            type="button"
            className="nodrag nopan flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-border)] bg-white/95 text-[var(--color-sage-dark)] shadow-sm hover:bg-white"
            title="Árboles vinculados"
            aria-label="Árboles vinculados"
            aria-expanded={menuOpen}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setMenuOpen((v) => !v);
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <GitBranch className="h-4 w-4" />
          </button>
          {menuOpen ? (
            <div
              className="nodrag nopan absolute right-0 mt-1 w-56 rounded-xl border border-[var(--color-border)] bg-white p-1 shadow-lg"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
                Ir a otro árbol
              </p>
              {links.map((link) => (
                <button
                  key={`${link.treeId}:${link.personId}`}
                  type="button"
                  className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-[#2c2c2c] hover:bg-[var(--color-sage-soft)]"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    data.onOpenLinkedTree?.(link);
                  }}
                >
                  {link.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="mt-2 max-w-full truncate text-center text-base font-medium leading-tight text-[#2c2c2c]">
        {data.firstName}
      </p>
      <p className="max-w-full truncate text-center text-base leading-tight text-[#525252]">
        {data.lastName}
      </p>
      {data.dateSummary ? (
        <p className="mt-0.5 max-w-full truncate text-center text-sm text-[#737373]">
          {data.dateSummary}
        </p>
      ) : null}
      <Handle type="source" position={Position.Bottom} id="family-out" className="!opacity-0" />
    </div>
  );
}

export const PersonNode = memo(PersonNodeComponent);
