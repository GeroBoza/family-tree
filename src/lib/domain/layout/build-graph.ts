import type {
  LayoutParentLink,
  LayoutPartnership,
  LayoutPerson,
  VisualEdge,
  VisualGraph,
  VisualNode,
} from "./types";

/** Firma estable del conjunto de progenitores de un hijo. */
function parentSetKey(parentIds: string[]): string {
  return [...parentIds].sort().join("|");
}

/**
 * Transforma el dominio familiar en un grafo visual.
 * - Una miniatura por persona.
 * - Nodos auxiliares "family" agrupan exactamente el mismo conjunto de progenitores.
 * - Parejas son aristas simétricas; filiación pasa por el nodo family cuando hay progenitores.
 */
export function buildVisualGraph(input: {
  people: LayoutPerson[];
  parentLinks: LayoutParentLink[];
  partnerships: LayoutPartnership[];
}): VisualGraph {
  const people = [...input.people].sort((a, b) => a.id.localeCompare(b.id));
  const parentLinks = [...input.parentLinks].sort((a, b) => {
    const c = a.childId.localeCompare(b.childId);
    if (c !== 0) return c;
    return a.parentId.localeCompare(b.parentId);
  });
  const partnerships = [...input.partnerships].sort((a, b) =>
    a.id.localeCompare(b.id),
  );

  const nodes: VisualNode[] = people.map((p) => ({
    id: `person:${p.id}`,
    kind: "person" as const,
    personId: p.id,
    label: `${p.firstName} ${p.lastName}`.trim(),
  }));

  const edges: VisualEdge[] = [];

  // Agrupar hijos por conjunto exacto de progenitores
  const childToParents = new Map<string, string[]>();
  for (const link of parentLinks) {
    const list = childToParents.get(link.childId) ?? [];
    list.push(link.parentId);
    childToParents.set(link.childId, list);
  }

  const familyGroups = new Map<
    string,
    { parentIds: string[]; childIds: string[] }
  >();

  for (const [childId, parents] of [...childToParents.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const uniqueParents = [...new Set(parents)].sort();
    if (uniqueParents.length === 0) continue;
    const key = parentSetKey(uniqueParents);
    let group = familyGroups.get(key);
    if (!group) {
      group = { parentIds: uniqueParents, childIds: [] };
      familyGroups.set(key, group);
    }
    group.childIds.push(childId);
  }

  for (const [key, group] of [...familyGroups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const familyId = `family:${key}`;
    nodes.push({
      id: familyId,
      kind: "family",
      parentIds: group.parentIds,
      childIds: [...group.childIds].sort(),
      label: "familia",
    });

    for (const parentId of group.parentIds) {
      edges.push({
        id: `fp:${familyId}:${parentId}`,
        source: `person:${parentId}`,
        target: familyId,
        kind: "family-parent",
      });
    }

    for (const childId of [...group.childIds].sort()) {
      const roles = parentLinks
        .filter((l) => l.childId === childId)
        .sort((a, b) => a.parentId.localeCompare(b.parentId));
      edges.push({
        id: `fc:${familyId}:${childId}`,
        source: familyId,
        target: `person:${childId}`,
        kind: "family-child",
        role: roles[0]?.role,
      });
    }
  }

  for (const p of partnerships) {
    edges.push({
      id: `partnership:${p.id}`,
      source: `person:${p.personAId}`,
      target: `person:${p.personBId}`,
      kind: "partnership",
      status: p.status,
      type: p.type,
    });
  }

  // Personas sin relaciones quedan como nodos sueltos (ya incluidas)
  return { nodes, edges };
}
