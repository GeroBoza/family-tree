export type LayoutPerson = {
  id: string;
  firstName: string;
  lastName: string;
  vitalStatus: "LIVING" | "DECEASED" | "UNKNOWN";
  birthSummary: string | null;
  photoUrl: string | null;
};

export type LayoutParentLink = {
  parentId: string;
  childId: string;
  role: "FATHER" | "MOTHER";
};

export type LayoutPartnership = {
  id: string;
  personAId: string;
  personBId: string;
  type: "PARTNERSHIP" | "MARRIAGE";
  status: "CURRENT" | "SEPARATED" | "DIVORCED" | "ENDED_BY_DEATH";
};

export type VisualNodeKind = "person" | "family";

export type VisualNode = {
  id: string;
  kind: VisualNodeKind;
  personId?: string;
  /** Ids de progenitores agrupados (solo nodos family). */
  parentIds?: string[];
  /** Hijos del mismo conjunto de progenitores (solo nodos family). */
  childIds?: string[];
  label?: string;
};

export type VisualEdgeKind = "partnership" | "parenthood" | "family-parent" | "family-child";

export type VisualEdge = {
  id: string;
  source: string;
  target: string;
  kind: VisualEdgeKind;
  status?: LayoutPartnership["status"];
  type?: LayoutPartnership["type"];
  role?: LayoutParentLink["role"];
};

export type VisualGraph = {
  nodes: VisualNode[];
  edges: VisualEdge[];
};

export type PositionedNode = VisualNode & {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LayoutResult = {
  nodes: PositionedNode[];
  edges: VisualEdge[];
  width: number;
  height: number;
};
