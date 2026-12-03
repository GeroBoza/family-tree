import { FamilyRuleError, type ParentChildLink, type ParentRole, type PartnershipLink } from "./types";

/** Orden canónico para evitar duplicados simétricos A-B / B-A. */
export function canonicalPartnerPair(
  id1: string,
  id2: string,
): { personAId: string; personBId: string } {
  if (id1 === id2) {
    throw new FamilyRuleError(
      "SELF_PARTNERSHIP",
      "Una persona no puede ser pareja de sí misma.",
    );
  }
  return id1 < id2
    ? { personAId: id1, personBId: id2 }
    : { personAId: id2, personBId: id1 };
}

export function assertDistinctPeople(parentId: string, childId: string): void {
  if (parentId === childId) {
    throw new FamilyRuleError(
      "SELF_PARENT",
      "Una persona no puede ser progenitora de sí misma.",
    );
  }
}

/** Máximo dos FATHER y dos MOTHER por hijo. */
export function assertParentRoleLimits(
  existing: ParentChildLink[],
  childId: string,
  role: ParentRole,
  parentId: string,
): void {
  assertDistinctPeople(parentId, childId);

  const forChild = existing.filter((l) => l.childId === childId);
  if (forChild.some((l) => l.parentId === parentId)) {
    throw new FamilyRuleError(
      "DUPLICATE_PARENT_LINK",
      "Esa relación progenitor-hijo ya existe.",
    );
  }

  // Misma persona no puede ocupar ambos roles sobre el mismo hijo
  // (cubierto por unique parentId+childId; reforzado aquí).

  const sameRole = forChild.filter((l) => l.role === role);
  if (sameRole.length >= 2) {
    throw new FamilyRuleError(
      "PARENT_ROLE_LIMIT",
      role === "FATHER"
        ? "Ya hay dos vínculos de padre para esta persona."
        : "Ya hay dos vínculos de madre para esta persona.",
    );
  }
}

/** Construye el grafo de ascendencia: hijo → padres. */
export function buildParentMap(
  links: ParentChildLink[],
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const link of links) {
    let set = map.get(link.childId);
    if (!set) {
      set = new Set();
      map.set(link.childId, set);
    }
    set.add(link.parentId);
  }
  return map;
}

/**
 * Detecta si agregar parentId → childId crearía un ciclo de ascendencia.
 * Un ciclo existe si childId ya es ancestro (directo o indirecto) de parentId.
 */
export function wouldCreateAncestryCycle(
  links: ParentChildLink[],
  parentId: string,
  childId: string,
): boolean {
  if (parentId === childId) return true;
  const parentMap = buildParentMap(links);

  // ¿Es childId ancestro de parentId?
  const stack = [parentId];
  const visited = new Set<string>();
  while (stack.length) {
    const current = stack.pop()!;
    if (current === childId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const parents = parentMap.get(current);
    if (parents) {
      for (const p of parents) stack.push(p);
    }
  }
  return false;
}

export function assertNoAncestryCycle(
  links: ParentChildLink[],
  parentId: string,
  childId: string,
): void {
  if (wouldCreateAncestryCycle(links, parentId, childId)) {
    throw new FamilyRuleError(
      "ANCESTRY_CYCLE",
      "Esa relación crearía un ciclo de ascendencia.",
    );
  }
}

export function validateNewParentChild(
  existing: ParentChildLink[],
  parentId: string,
  childId: string,
  role: ParentRole,
): void {
  assertParentRoleLimits(existing, childId, role, parentId);
  assertNoAncestryCycle(existing, parentId, childId);
}

export function findExistingPartnership(
  existing: PartnershipLink[],
  id1: string,
  id2: string,
): PartnershipLink | undefined {
  const { personAId, personBId } = canonicalPartnerPair(id1, id2);
  return existing.find(
    (p) => p.personAId === personAId && p.personBId === personBId,
  );
}

export function validateNewPartnership(
  existing: PartnershipLink[],
  id1: string,
  id2: string,
): { personAId: string; personBId: string } {
  const pair = canonicalPartnerPair(id1, id2);
  if (findExistingPartnership(existing, id1, id2)) {
    throw new FamilyRuleError(
      "DUPLICATE_PARTNERSHIP",
      "Ya existe una relación de pareja entre estas personas.",
    );
  }
  return pair;
}

/** Hermanos: comparten al menos un progenitor. */
export function getSiblingIds(
  links: ParentChildLink[],
  personId: string,
): string[] {
  const parents = links.filter((l) => l.childId === personId).map((l) => l.parentId);
  if (!parents.length) return [];
  const siblings = new Set<string>();
  for (const link of links) {
    if (parents.includes(link.parentId) && link.childId !== personId) {
      siblings.add(link.childId);
    }
  }
  return [...siblings].sort();
}

export function getChildrenIds(
  links: ParentChildLink[],
  parentId: string,
): string[] {
  return links
    .filter((l) => l.parentId === parentId)
    .map((l) => l.childId)
    .sort();
}

export function getParentIds(
  links: ParentChildLink[],
  childId: string,
): string[] {
  return links
    .filter((l) => l.childId === childId)
    .map((l) => l.parentId)
    .sort();
}

export function getPartnerIds(
  partnerships: PartnershipLink[],
  personId: string,
): string[] {
  const ids: string[] = [];
  for (const p of partnerships) {
    if (p.personAId === personId) ids.push(p.personBId);
    else if (p.personBId === personId) ids.push(p.personAId);
  }
  return ids.sort();
}

/**
 * Valida un conjunto completo de vínculos (p. ej. importación).
 * Orden estable por ids para resultados deterministas.
 */
export function validateParentGraph(links: ParentChildLink[]): void {
  const sorted = [...links].sort((a, b) => {
    const c = a.childId.localeCompare(b.childId);
    if (c !== 0) return c;
    const p = a.parentId.localeCompare(b.parentId);
    if (p !== 0) return p;
    return a.role.localeCompare(b.role);
  });

  const accepted: ParentChildLink[] = [];
  for (const link of sorted) {
    validateNewParentChild(accepted, link.parentId, link.childId, link.role);
    accepted.push(link);
  }
}

export function validatePartnershipGraph(links: PartnershipLink[]): void {
  const accepted: PartnershipLink[] = [];
  for (const link of links) {
    const pair = validateNewPartnership(accepted, link.personAId, link.personBId);
    accepted.push({ ...link, ...pair });
  }
}
