"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  BackgroundVariant,
} from "@xyflow/react";
import { PersonNode, type PersonFlowNode } from "./person-node";
import { FamilyNode } from "./family-node";
import { FiliationEdge } from "./filiation-edge";
import { captureReactFlowPng } from "./export-png";
import type { TreeSnapshot } from "./types";
import { loadViewport, saveViewport } from "@/lib/viewport";
import { apiFetch } from "@/lib/api-client";

const nodeTypes = { person: PersonNode, family: FamilyNode };
const edgeTypes = { filiation: FiliationEdge };

const FAMILY_W = 16;
const FAMILY_H = 16;
const UNION_OFFSET = 24;
const MIN_TRUNK_GAP = 64;

type FamilyNodeData = {
  label?: string;
  parentIds?: string[];
  childIds?: string[];
};

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
}

/** Recentra hubs family tras mover personas (mismo criterio que el backend). */
function recenterFamilyHubs(nodes: Node[]): Node[] {
  const next = nodes.map((n) => ({
    ...n,
    position: { ...n.position },
    data: { ...(n.data as object) },
  }));
  const map = new Map(next.map((n) => [n.id, n]));

  for (const family of next.filter((n) => n.type === "family")) {
    const data = family.data as FamilyNodeData;
    const parents = (data.parentIds ?? [])
      .map((id) => map.get(`person:${id}`))
      .filter((n): n is Node => n != null);
    const children = (data.childIds ?? [])
      .map((id) => map.get(`person:${id}`))
      .filter((n): n is Node => n != null);
    if (!children.length) continue;

    if (parents.length >= 2) {
      const parentY = median(parents.map((p) => p.position.y));
      for (const parent of parents) parent.position.y = parentY;
    }

    const parentCenters = parents.map((p) => {
      const w = typeof p.width === "number" ? p.width : 250;
      return p.position.x + w / 2;
    });
    const childCenters = children.map((c) => {
      const w = typeof c.width === "number" ? c.width : 250;
      return c.position.x + w / 2;
    });

    const hubCenterX = parentCenters.length
      ? (Math.min(...parentCenters) + Math.max(...parentCenters)) / 2
      : (Math.min(...childCenters) + Math.max(...childCenters)) / 2;

    const parentBottom = parents.length
      ? Math.max(
          ...parents.map((p) => {
            const h = typeof p.height === "number" ? p.height : 280;
            return p.position.y + h;
          }),
        )
      : Math.min(...children.map((c) => c.position.y)) - MIN_TRUNK_GAP;

    family.position.x = hubCenterX - FAMILY_W / 2;
    family.position.y = parentBottom + UNION_OFFSET;
  }

  return next;
}

function toFlow(
  snapshot: TreeSnapshot,
  selectedId: string | null,
  canArrange: boolean,
) {
  const peopleById = new Map(snapshot.people.map((p) => [p.id, p]));
  const nodes: Node[] = snapshot.layout.nodes.map((n) => {
    if (n.kind === "family") {
      return {
        id: n.id,
        type: "family",
        position: { x: n.x, y: n.y },
        data: {
          label: n.label,
          parentIds: n.parentIds,
          childIds: n.childIds,
        } satisfies FamilyNodeData,
        draggable: false,
        selectable: false,
      };
    }
    const person = peopleById.get(n.personId!);
    return {
      id: n.id,
      type: "person",
      position: { x: n.x, y: n.y },
      data: {
        personId: n.personId!,
        firstName: person?.firstName ?? "",
        lastName: person?.lastName ?? "",
        dateSummary: person?.dateSummary ?? null,
        photoUrl: person?.photoUrl ?? null,
        vitalStatus: person?.vitalStatus ?? "UNKNOWN",
        selected: selectedId === n.personId,
      },
      draggable: canArrange,
    } satisfies PersonFlowNode;
  });

  const positionById = new Map(
    snapshot.layout.nodes.map((n) => [n.id, { x: n.x, y: n.y }] as const),
  );

  const edges: Edge[] = snapshot.layout.edges.map((e) => {
    const isPartnership = e.kind === "partnership";
    const ended = Boolean(e.status && e.status !== "CURRENT");

    if (isPartnership) {
      const a = positionById.get(e.source);
      const b = positionById.get(e.target);
      const sourceIsLeft = !a || !b ? true : a.x <= b.x;
      const source = sourceIsLeft ? e.source : e.target;
      const target = sourceIsLeft ? e.target : e.source;
      return {
        id: e.id,
        source,
        target,
        sourceHandle: "partner-right",
        targetHandle: "partner-left",
        type: "straight",
        animated: false,
        style: {
          stroke: ended ? "rgba(107,143,113,0.45)" : "rgba(107,143,113,0.95)",
          strokeWidth: 2.5,
          strokeDasharray: ended ? "4 4" : undefined,
        },
        label: ended
          ? e.status === "ENDED_BY_DEATH"
            ? "finalizada"
            : String(e.status).toLowerCase()
          : undefined,
        labelStyle: { fontSize: 10, fill: "#666" },
        focusable: false,
        interactionWidth: 8,
      };
    }

    const rail =
      e.kind === "family-parent"
        ? ("parent" as const)
        : ("child" as const);

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: "family-out",
      targetHandle: "family-in",
      type: "filiation",
      data: { rail },
      animated: false,
      style: {
        stroke: "rgba(44,44,44,0.4)",
        strokeWidth: 1.5,
      },
      focusable: false,
      interactionWidth: 8,
    };
  });

  return { nodes, edges };
}

function BoardInner({
  snapshot,
  selectedPersonId,
  onSelectPerson,
  userId,
  boardTheme,
  onLayoutSaved,
}: {
  snapshot: TreeSnapshot;
  selectedPersonId: string | null;
  onSelectPerson: (id: string | null) => void;
  userId: string;
  boardTheme: "light" | "dark";
  onLayoutSaved?: () => void;
}) {
  const canArrange =
    snapshot.canArrangeLayout === true ||
    snapshot.role === "OWNER" ||
    snapshot.role === "ORGANIZER";

  const { fitView, setCenter, getViewport, setViewport, getNodes } =
    useReactFlow();
  const structureKey = useMemo(
    () =>
      JSON.stringify({
        people: snapshot.people.map((p) => p.id).sort(),
        parents: snapshot.parentLinks.map((l) => l.id).sort(),
        partners: snapshot.partnerships.map((p) => p.id).sort(),
      }),
    [snapshot.people, snapshot.parentLinks, snapshot.partnerships],
  );

  const flow = useMemo(
    () => toFlow(snapshot, selectedPersonId, canArrange),
    [snapshot, selectedPersonId, canArrange],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState(flow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flow.edges);
  const prevStructure = useRef(structureKey);
  const hydrated = useRef(false);
  const dragging = useRef(false);
  const saving = useRef(false);

  useEffect(() => {
    if (dragging.current) return;
    setNodes(flow.nodes);
    setEdges(flow.edges);
  }, [flow.nodes, flow.edges, setNodes, setEdges]);

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      const saved = loadViewport(userId, snapshot.tree.id);
      if (saved) {
        void setViewport(saved);
      } else {
        void fitView({ padding: 0.2, duration: 400 });
      }
      return;
    }
    if (prevStructure.current !== structureKey) {
      prevStructure.current = structureKey;
    }
  }, [structureKey, fitView, setViewport, userId, snapshot.tree.id]);

  useEffect(() => {
    const id = window.setInterval(() => {
      saveViewport(userId, snapshot.tree.id, getViewport());
    }, 2000);
    return () => window.clearInterval(id);
  }, [getViewport, snapshot.tree.id, userId]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type === "person") {
        const personId = (node.data as PersonFlowNode["data"]).personId;
        onSelectPerson(personId);
      }
    },
    [onSelectPerson],
  );

  const onNodeDragStart = useCallback(() => {
    dragging.current = true;
  }, []);

  const onNodeDragStop = useCallback(
    async (_event: MouseEvent | TouchEvent, node: Node) => {
      dragging.current = false;
      if (!canArrange || saving.current || node.type !== "person") return;

      setNodes((curr) => recenterFamilyHubs(curr));

      const moved = {
        personId: (node.data as PersonFlowNode["data"]).personId,
        x: node.position.x,
        y: node.position.y,
      };

      saving.current = true;
      try {
        const res = await apiFetch(`/api/trees/${snapshot.tree.id}/layout`, {
          method: "PATCH",
          body: JSON.stringify({
            expectedVersion: snapshot.tree.contentVersion,
            positions: [moved],
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          console.error("[layout]", body.error || res.statusText);
          setNodes(flow.nodes);
          return;
        }
        onLayoutSaved?.();
      } catch (err) {
        console.error("[layout]", err);
        setNodes(flow.nodes);
      } finally {
        saving.current = false;
      }
    },
    [
      canArrange,
      flow.nodes,
      onLayoutSaved,
      setNodes,
      snapshot.tree.contentVersion,
      snapshot.tree.id,
    ],
  );

  useEffect(() => {
    const api = window as unknown as {
      __origenesFitView?: () => void;
      __origenesCenterPerson?: (id: string) => void;
      __origenesExportPng?: (backgroundColor: string) => Promise<string>;
    };

    api.__origenesFitView = () => {
      void fitView({ padding: 0.2, duration: 500 });
    };
    api.__origenesCenterPerson = (personId: string) => {
      const node = nodes.find(
        (n) =>
          n.type === "person" &&
          (n.data as PersonFlowNode["data"]).personId === personId,
      );
      if (node) {
        void setCenter(node.position.x + 100, node.position.y + 116, {
          zoom: 1.1,
          duration: 500,
        });
      }
    };
    api.__origenesExportPng = async (backgroundColor: string) =>
      captureReactFlowPng({
        nodes: getNodes(),
        backgroundColor,
      });

    return () => {
      delete api.__origenesFitView;
      delete api.__origenesCenterPerson;
      delete api.__origenesExportPng;
    };
  }, [fitView, setCenter, nodes, getNodes]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodeClick={onNodeClick}
      onPaneClick={() => onSelectPerson(null)}
      onNodeDragStart={onNodeDragStart}
      onNodeDragStop={onNodeDragStop}
      nodesDraggable={canArrange}
      nodesConnectable={false}
      elementsSelectable
      panOnDrag
      zoomOnScroll
      zoomOnPinch
      minZoom={0.2}
      maxZoom={2}
      proOptions={{ hideAttribution: true }}
      className={boardTheme === "dark" ? "board-theme-dark" : "board-theme-light"}
      style={{
        backgroundColor: boardTheme === "dark" ? "#1c1f1d" : "#e7eee8",
      }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={18}
        size={1.25}
        bgColor={boardTheme === "dark" ? "#1c1f1d" : "#e7eee8"}
        color={
          boardTheme === "dark"
            ? "rgba(247,243,234,0.14)"
            : "rgba(44,68,50,0.16)"
        }
      />
      <Controls showInteractive={false} className="!rounded-2xl" />
      <MiniMap
        className="hidden md:block"
        pannable
        zoomable
        bgColor={boardTheme === "dark" ? "#141714" : "#ffffff"}
        maskColor={
          boardTheme === "dark"
            ? "rgba(28,31,29,0.65)"
            : "rgba(231,238,232,0.7)"
        }
        nodeColor={(n) =>
          n.type === "family"
            ? "#6B8F71"
            : boardTheme === "dark"
              ? "#3d4f40"
              : "#9bb6a0"
        }
      />
    </ReactFlow>
  );
}

export function TreeBoard(props: {
  snapshot: TreeSnapshot;
  selectedPersonId: string | null;
  onSelectPerson: (id: string | null) => void;
  userId: string;
  boardTheme: "light" | "dark";
  onLayoutSaved?: () => void;
}) {
  return (
    <ReactFlowProvider>
      <div className="h-full w-full">
        <BoardInner {...props} />
      </div>
    </ReactFlowProvider>
  );
}

export function fitTreeView() {
  (window as unknown as { __origenesFitView?: () => void }).__origenesFitView?.();
}

export function centerPerson(personId: string) {
  (
    window as unknown as { __origenesCenterPerson?: (id: string) => void }
  ).__origenesCenterPerson?.(personId);
}

export async function exportTreePng(backgroundColor: string): Promise<string> {
  const fn = (
    window as unknown as {
      __origenesExportPng?: (backgroundColor: string) => Promise<string>;
    }
  ).__origenesExportPng;
  if (!fn) throw new Error("El lienzo aún no está listo para exportar.");
  return fn(backgroundColor);
}
