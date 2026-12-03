"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { getInitials } from "@/lib/utils";
import { cn } from "@/lib/utils";

export type PersonNodeData = {
  personId: string;
  firstName: string;
  lastName: string;
  dateSummary: string | null;
  photoUrl: string | null;
  vitalStatus: "LIVING" | "DECEASED" | "UNKNOWN";
  selected: boolean;
};

export type PersonFlowNode = Node<PersonNodeData, "person">;

/** Altura del centro del avatar (borde superior del nodo → centro del círculo). */
const AVATAR_CENTER_TOP = 36;

function PersonNodeComponent({ data }: NodeProps<PersonFlowNode>) {
  const deceased = data.vitalStatus === "DECEASED";
  return (
    <div
      className={cn(
        "relative flex w-[112px] flex-col items-center rounded-3xl px-1 py-1 transition",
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
          "relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[var(--color-sage-soft)] text-sm font-semibold shadow-md",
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
            crossOrigin="anonymous"
            className="h-full w-full object-cover"
          />
        ) : (
          getInitials(data.firstName, data.lastName)
        )}
        {deceased ? <span className="sr-only">Fallecida/o</span> : null}
      </div>
      <p className="mt-2 max-w-full truncate text-center text-xs font-medium leading-tight text-[#2c2c2c]">
        {data.firstName}
      </p>
      <p className="max-w-full truncate text-center text-xs leading-tight text-[#525252]">
        {data.lastName}
      </p>
      {data.dateSummary ? (
        <p className="mt-0.5 max-w-full truncate text-center text-[10px] text-[#737373]">
          {data.dateSummary}
        </p>
      ) : null}
      <Handle type="source" position={Position.Bottom} id="family-out" className="!opacity-0" />
    </div>
  );
}

export const PersonNode = memo(PersonNodeComponent);
