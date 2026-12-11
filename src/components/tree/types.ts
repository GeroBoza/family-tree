export type TreePerson = {
  id: string;
  firstName: string;
  lastName: string;
  biography: string | null;
  vitalStatus: "LIVING" | "DECEASED" | "UNKNOWN";
  birth: {
    precision: string;
    certainty: string;
    year: number | null;
    month: number | null;
    day: number | null;
  };
  death: {
    precision: string;
    certainty: string;
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  dateSummary: string | null;
  photoUrl: string | null;
  photoExpiresAt: string | null;
  linkedTrees?: Array<{
    treeId: string;
    name: string;
    personId: string;
  }>;
};

export type TreeSnapshot = {
  tree: {
    id: string;
    name: string;
    description: string | null;
    contentVersion: number;
    updatedAt: string;
  };
  role: "OWNER" | "ORGANIZER" | "EDITOR" | "VIEWER";
  canArrangeLayout?: boolean;
  people: TreePerson[];
  parentLinks: Array<{
    id: string;
    parentId: string;
    childId: string;
    role: "FATHER" | "MOTHER";
  }>;
  partnerships: Array<{
    id: string;
    personAId: string;
    personBId: string;
    type: "PARTNERSHIP" | "MARRIAGE";
    status: "CURRENT" | "SEPARATED" | "DIVORCED" | "ENDED_BY_DEATH";
    notes: string | null;
  }>;
  members?: Array<{
    id: string;
    role: string;
    joinedAt: string;
    user: { id: string; name: string; email: string };
  }>;
  layout: {
    nodes: Array<{
      id: string;
      kind: "person" | "family";
      personId?: string;
      parentIds?: string[];
      childIds?: string[];
      label?: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      kind: string;
      status?: string;
      type?: string;
      role?: string;
    }>;
    width: number;
    height: number;
  };
};
