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

type FamilyNodeData = {
  label?: string;
  parentIds?: string[];
  childIds?: string[];
  movable?: boolean;
};

function toFlow(
  snapshot: TreeSnapshot,
  selectedId: string | null,
  canArrange: boolean,
  onOpenLinkedTree?: (link: {
    treeId: string;
    name: string;
    personId: string;
  }) => void,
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
          movable: canArrange,
        } satisfies FamilyNodeData,
        draggable: canArrange,
        selectable: false,
        zIndex: 5,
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
        linkedTrees: person?.linkedTrees ?? [],
        onOpenLinkedTree,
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
  onOpenLinkedTree,
  userId,
  boardTheme,
  onLayoutSaved,
}: {
  snapshot: TreeSnapshot;
  selectedPersonId: string | null;
  onSelectPerson: (id: string | null) => void;
  onOpenLinkedTree?: (link: {
    treeId: string;
    name: string;
    personId: string;
  }) => void;
  userId: string;
  boardTheme: "light" | "dark";
  onLayoutSaved?: (update: {
    contentVersion: number;
    nodeId: string;
    x: number;
    y: number;
  }) => void;
}) {
  const canArrange =
    snapshot.canArrangeLayout === true ||
    snapshot.role === "OWNER" ||
    snapshot.role === "ORGANIZER" ||
    snapshot.role === "EDITOR";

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

  const openLinkedTreeRef = useRef(onOpenLinkedTree);
  openLinkedTreeRef.current = onOpenLinkedTree;

  const flow = useMemo(
    () =>
      toFlow(snapshot, selectedPersonId, canArrange, (link) => {
        openLinkedTreeRef.current?.(link);
      }),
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
      if (
        !canArrange ||
        saving.current ||
        (node.type !== "person" && node.type !== "family")
      ) {
        return;
      }

      const body =
        node.type === "family"
          ? {
              expectedVersion: snapshot.tree.contentVersion,
              hubs: [
                {
                  nodeId: node.id,
                  x: node.position.x,
                  y: node.position.y,
                },
              ],
            }
          : {
              expectedVersion: snapshot.tree.contentVersion,
              positions: [
                {
                  personId: (node.data as PersonFlowNode["data"]).personId,
                  x: node.position.x,
                  y: node.position.y,
                },
              ],
            };

      saving.current = true;
      try {
        const res = await apiFetch(`/api/trees/${snapshot.tree.id}/layout`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          console.error("[layout]", body.error || res.statusText);
          setNodes(flow.nodes);
          return;
        }
        const saved = (await res.json()) as { contentVersion?: number };
        const nodeId =
          node.type === "family"
            ? node.id
            : `person:${(node.data as PersonFlowNode["data"]).personId}`;
        if (typeof saved.contentVersion === "number") {
          onLayoutSaved?.({
            contentVersion: saved.contentVersion,
            nodeId,
            x: node.position.x,
            y: node.position.y,
          });
        }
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
        void setCenter(node.position.x + 100, node.position.y + 110, {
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
  onOpenLinkedTree?: (link: {
    treeId: string;
    name: string;
    personId: string;
  }) => void;
  userId: string;
  boardTheme: "light" | "dark";
  onLayoutSaved?: (update: {
    contentVersion: number;
    nodeId: string;
    x: number;
    y: number;
  }) => void;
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
