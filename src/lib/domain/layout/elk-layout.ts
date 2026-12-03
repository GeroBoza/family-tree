import ELK, { type ElkExtendedEdge, type ElkNode } from "elkjs/lib/elk.bundled.js";
import { buildVisualGraph } from "./build-graph";
import type {
  LayoutParentLink,
  LayoutPartnership,
  LayoutPerson,
  LayoutResult,
  PositionedNode,
} from "./types";

const elk = new ELK();

const PERSON_W = 112;
const PERSON_H = 140;
const FAMILY_W = 16;
const FAMILY_H = 16;
/** Separación horizontal entre miembros de una pareja (borde izquierdo a borde izquierdo). */
const PARTNER_GAP = PERSON_W + 36;
/** Hueco extra entre una unidad de pareja y el siguiente hermano. */
const AFTER_COUPLE_GAP = PERSON_W + 48;
/** Separación mínima entre personas sueltas en la misma banda. */
const PERSON_MIN_GAP = PERSON_W + 24;

/**
 * Calcula posiciones con ELK (layered, ancestros arriba).
 * Determinista: orden estable de nodos/aristas vía orden lexicográfico.
 */
export async function computeFamilyLayout(input: {
  people: LayoutPerson[];
  parentLinks: LayoutParentLink[];
  partnerships: LayoutPartnership[];
}): Promise<LayoutResult> {
  const graph = buildVisualGraph(input);

  const filiationDegree = buildFiliationDegree(input.parentLinks);
  const partnerOf = buildPartnerMap(input.partnerships);

  const elkNode: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "DOWN",
      "elk.spacing.nodeNode": "64",
      "elk.layered.spacing.nodeNodeBetweenLayers": "120",
      "elk.layered.spacing.edgeNodeBetweenLayers": "28",
      "elk.spacing.edgeNode": "28",
      "elk.spacing.edgeEdge": "18",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.padding": "[48,48,48,48]",
      "elk.separateConnectedComponents": "true",
      "elk.spacing.componentComponent": "96",
    },
    children: graph.nodes.map((n) => ({
      id: n.id,
      width: n.kind === "person" ? PERSON_W : FAMILY_W,
      height: n.kind === "person" ? PERSON_H : FAMILY_H,
    })),
    edges: graph.edges.map((e): ElkExtendedEdge => {
      const isPartnership = e.kind === "partnership";
      return {
        id: e.id,
        sources: [e.source],
        targets: [e.target],
        layoutOptions: isPartnership
          ? {
              "elk.layered.layering.layerConstraint": "SAME_LAYER",
              "elk.layered.priority.direction": "1",
            }
          : undefined,
      };
    }),
  };

  const laid = await elk.layout(elkNode);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  const nodes: PositionedNode[] = (laid.children ?? [])
    .map((child) => {
      const base = byId.get(child.id);
      if (!base) return null;
      return {
        ...base,
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? PERSON_W,
        height: child.height ?? PERSON_H,
      };
    })
    .filter((n): n is PositionedNode => n != null)
    .sort((a, b) => a.id.localeCompare(b.id));

  placePartnersSideBySide(nodes, input.partnerships, filiationDegree);
  packSiblingRows(nodes, input.parentLinks, partnerOf);
  resolvePersonOverlaps(nodes, partnerOf);
  repositionFamilyHubs(nodes);

  const width = Math.max(400, ...nodes.map((n) => n.x + n.width), 0);
  const height = Math.max(300, ...nodes.map((n) => n.y + n.height), 0);

  return {
    nodes,
    edges: graph.edges,
    width,
    height,
  };
}

function buildFiliationDegree(links: LayoutParentLink[]): Map<string, number> {
  const degree = new Map<string, number>();
  for (const link of links) {
    degree.set(link.parentId, (degree.get(link.parentId) ?? 0) + 1);
    degree.set(link.childId, (degree.get(link.childId) ?? 0) + 1);
  }
  return degree;
}

/** personaId → partnerId (solo CURRENT). */
function buildPartnerMap(partnerships: LayoutPartnership[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of partnerships) {
    if (p.status !== "CURRENT") continue;
    map.set(p.personAId, p.personBId);
    map.set(p.personBId, p.personAId);
  }
  return map;
}

/**
 * Coloca parejas actuales lado a lado.
 * El ancla (más vínculos de filiación, o id menor) conserva su posición;
 * la otra persona se ubica a su derecha con separación fija.
 */
function placePartnersSideBySide(
  nodes: PositionedNode[],
  partnerships: LayoutPartnership[],
  filiationDegree: Map<string, number>,
): void {
  const map = new Map(nodes.map((n) => [n.id, n]));
  const current = [...partnerships]
    .filter((p) => p.status === "CURRENT")
    .sort((a, b) => a.id.localeCompare(b.id));

  for (const p of current) {
    const a = map.get(`person:${p.personAId}`);
    const b = map.get(`person:${p.personBId}`);
    if (!a || !b) continue;

    const degA = filiationDegree.get(p.personAId) ?? 0;
    const degB = filiationDegree.get(p.personBId) ?? 0;

    let anchor = a;
    let partner = b;
    if (degB > degA || (degB === degA && p.personBId < p.personAId)) {
      anchor = b;
      partner = a;
    }

    partner.y = anchor.y;
    partner.x = anchor.x + PARTNER_GAP;
  }
}

/**
 * Reordena hermanos de un mismo conjunto de progenitores dejando
 * cada pareja como unidad (ancla + cónyuge) para no intercalarla en el bus.
 */
function packSiblingRows(
  nodes: PositionedNode[],
  parentLinks: LayoutParentLink[],
  partnerOf: Map<string, string>,
): void {
  const map = new Map(nodes.map((n) => [n.id, n]));

  const childToParents = new Map<string, string>();
  const parentsOfChild = new Map<string, string[]>();
  for (const link of parentLinks) {
    const list = parentsOfChild.get(link.childId) ?? [];
    list.push(link.parentId);
    parentsOfChild.set(link.childId, list);
  }
  for (const [childId, parents] of parentsOfChild) {
    childToParents.set(childId, [...parents].sort().join("|"));
  }

  const groups = new Map<string, string[]>();
  for (const [childId, key] of [...childToParents.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const list = groups.get(key) ?? [];
    list.push(childId);
    groups.set(key, list);
  }

  for (const childIds of groups.values()) {
    const needsPack =
      childIds.length > 1 || childIds.some((id) => partnerOf.has(id));
    if (!needsPack) continue;

    const units: Array<{ leadId: string; memberIds: string[] }> = [];
    const seen = new Set<string>();

    const orderedChildren = [...childIds].sort((a, b) => {
      const na = map.get(`person:${a}`);
      const nb = map.get(`person:${b}`);
      return (na?.x ?? 0) - (nb?.x ?? 0) || a.localeCompare(b);
    });

    for (const childId of orderedChildren) {
      if (seen.has(childId)) continue;
      const partnerId = partnerOf.get(childId);
      // Agrupar pareja solo si el cónyuge no es hermano del mismo grupo.
      if (partnerId && !childIds.includes(partnerId)) {
        units.push({ leadId: childId, memberIds: [childId, partnerId] });
        seen.add(childId);
        seen.add(partnerId);
      } else {
        units.push({ leadId: childId, memberIds: [childId] });
        seen.add(childId);
      }
    }

    const leads = units
      .map((u) => map.get(`person:${u.leadId}`))
      .filter((n): n is PositionedNode => n != null);
    if (!leads.length) continue;

    const baseY = median(leads.map((n) => n.y));
    let cursor = Math.min(...leads.map((n) => n.x));

    for (const unit of units) {
      const lead = map.get(`person:${unit.leadId}`);
      if (!lead) continue;
      lead.x = cursor;
      lead.y = baseY;

      if (unit.memberIds.length === 2) {
        const partnerId = unit.memberIds.find((id) => id !== unit.leadId)!;
        const partner = map.get(`person:${partnerId}`);
        if (partner) {
          partner.x = lead.x + PARTNER_GAP;
          partner.y = baseY;
          cursor = partner.x + AFTER_COUPLE_GAP;
        } else {
          cursor = lead.x + PERSON_MIN_GAP;
        }
      } else {
        cursor = lead.x + PERSON_MIN_GAP;
      }
    }
  }
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
}

/** Espacio mínimo hub → hijos para que se vean tronco + barra de hermanos. */
const MIN_TRUNK_GAP = 100;
/** Separación hub justo debajo de los progenitores (barra de unión). */
const UNION_OFFSET = 24;

/**
 * Coloca el hub como en un árbol genealógico clásico:
 * círculo de unión bajo el centro de los progenitores; los hijos más abajo
 * para dejar tronco + bus horizontal compartido.
 */
function repositionFamilyHubs(nodes: PositionedNode[]): void {
  const map = new Map(nodes.map((n) => [n.id, n]));

  for (const family of nodes.filter((n) => n.kind === "family")) {
    const parents = (family.parentIds ?? [])
      .map((id) => map.get(`person:${id}`))
      .filter((n): n is PositionedNode => n != null);
    const children = (family.childIds ?? [])
      .map((id) => map.get(`person:${id}`))
      .filter((n): n is PositionedNode => n != null);

    if (!children.length) continue;

    // Alinear progenitores en la misma banda para la barra de unión.
    if (parents.length >= 2) {
      const parentY = median(parents.map((p) => p.y));
      for (const parent of parents) parent.y = parentY;
    }

    const parentCenters = parents.map((p) => p.x + p.width / 2);
    const childCenters = children.map((c) => c.x + c.width / 2);

    // Unión centrada entre progenitores (como el croquis: barra + círculo).
    const hubCenterX = parentCenters.length
      ? (Math.min(...parentCenters) + Math.max(...parentCenters)) / 2
      : (Math.min(...childCenters) + Math.max(...childCenters)) / 2;

    const parentBottom = parents.length
      ? Math.max(...parents.map((p) => p.y + p.height))
      : Math.min(...children.map((c) => c.y)) - MIN_TRUNK_GAP;

    const hubY = parentBottom + UNION_OFFSET;
    family.x = hubCenterX - FAMILY_W / 2;
    family.y = hubY;

    // Empujar la generación de hijos (y parejas en esa banda) si falta tronco.
    const hubBottom = hubY + FAMILY_H;
    const childTop = Math.min(...children.map((c) => c.y));
    const deficit = hubBottom + MIN_TRUNK_GAP - childTop;
    if (deficit <= 0) continue;

    const moved = new Set<string>();
    for (const child of children) {
      child.y += deficit;
      moved.add(child.id);
    }
    for (const node of nodes) {
      if (node.kind !== "person" || moved.has(node.id)) continue;
      if (Math.abs(node.y - childTop) < PERSON_H * 0.45) {
        node.y += deficit;
      }
    }
  }
}

/** Empuja personas que se solapan; no separa miembros de una pareja. */
function resolvePersonOverlaps(
  nodes: PositionedNode[],
  partnerOf: Map<string, string>,
): void {
  const persons = nodes
    .filter((n) => n.kind === "person")
    .sort((a, b) => a.id.localeCompare(b.id));

  for (let pass = 0; pass < 10; pass++) {
    let moved = false;
    const ordered = [...persons].sort(
      (a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id),
    );

    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const left = ordered[i]!;
        const right = ordered[j]!;
        const sameBand = Math.abs(left.y - right.y) < PERSON_H * 0.85;
        if (!sameBand) continue;

        const leftPersonId = left.personId;
        const rightPersonId = right.personId;
        const arePartners =
          leftPersonId &&
          rightPersonId &&
          partnerOf.get(leftPersonId) === rightPersonId;

        if (arePartners) {
          // Mantener separación exacta de pareja
          const expected = left.x + PARTNER_GAP;
          if (Math.abs(right.x - expected) > 0.5) {
            right.x = expected;
            right.y = left.y;
            moved = true;
          }
          continue;
        }

        if (Math.abs(right.x - left.x) >= PERSON_MIN_GAP) continue;

        const targetX = left.x + PERSON_MIN_GAP;
        if (right.x < targetX) {
          right.x = targetX;
          moved = true;
          // Si el de la derecha tiene pareja a su derecha, arrastrarla
          if (rightPersonId) {
            const mateId = partnerOf.get(rightPersonId);
            if (mateId) {
              const mate = ordered.find((n) => n.personId === mateId);
              if (mate && mate.x >= right.x) {
                mate.x = right.x + PARTNER_GAP;
                mate.y = right.y;
              }
            }
          }
        }
      }
    }
    if (!moved) break;
  }
}
