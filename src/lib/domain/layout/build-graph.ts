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

function coupleKey(a: string, b: string): string {
  return parentSetKey([a, b]);
}

/**
 * Resuelve el set de padres a una clave de hub familiar.
 * Si los padres son (subconjunto de) una única pareja CURRENT, unifica en esa pareja
 * para que hermanos con links incompletos compartan un solo círculo de unión.
 */
function resolveFamilyKey(
  parentIds: string[],
  currentCouples: Set<string>,
): { key: string; hubParentIds: string[] } {
  const sorted = [...new Set(parentIds)].sort();
  const exact = parentSetKey(sorted);

  if (sorted.length === 0) {
    return { key: exact, hubParentIds: sorted };
  }

  if (sorted.length === 2 && currentCouples.has(exact)) {
    return { key: exact, hubParentIds: sorted };
  }

  const supersets = [...currentCouples].filter((ck) => {
    const [a, b] = ck.split("|");
    return sorted.every((p) => p === a || p === b);
  });

  if (supersets.length === 1) {
    const key = supersets[0]!;
    return { key, hubParentIds: key.split("|") };
  }

  if (sorted.length === 1) {
    const containing = [...currentCouples].filter((ck) => {
      const parts = ck.split("|");
      return parts.includes(sorted[0]!);
    });
    if (containing.length === 1) {
      const key = containing[0]!;
      return { key, hubParentIds: key.split("|") };
    }
  }

  return { key: exact, hubParentIds: sorted };
}

/**
 * Transforma el dominio familiar en un grafo visual.
 * - Una miniatura por persona.
 * - Nodos auxiliares "family" agrupan el mismo conjunto de progenitores
 *   (fusionando subconjuntos de una pareja CURRENT).
 * - Parejas son aristas simétricas; filiación pasa por el nodo family.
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

  const currentCouples = new Set(
    partnerships
      .filter((p) => p.status === "CURRENT")
      .map((p) => coupleKey(p.personAId, p.personBId)),
  );

  const nodes: VisualNode[] = people.map((p) => ({
    id: `person:${p.id}`,
    kind: "person" as const,
    personId: p.id,
    label: `${p.firstName} ${p.lastName}`.trim(),
  }));

  const edges: VisualEdge[] = [];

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
    const { key, hubParentIds } = resolveFamilyKey(
      uniqueParents,
      currentCouples,
    );
    let group = familyGroups.get(key);
    if (!group) {
      group = { parentIds: hubParentIds, childIds: [] };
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

  return { nodes, edges };
}
