import { describe, expect, it } from "vitest";
import { buildVisualGraph } from "@/lib/domain/layout/build-graph";
import { computeFamilyLayout } from "@/lib/domain/layout/elk-layout";

const people = [
  { id: "a", firstName: "Ana", lastName: "Uno", vitalStatus: "LIVING" as const, birthSummary: null, photoUrl: null },
  { id: "b", firstName: "Bruno", lastName: "Dos", vitalStatus: "LIVING" as const, birthSummary: null, photoUrl: null },
  { id: "c", firstName: "Carla", lastName: "Tres", vitalStatus: "DECEASED" as const, birthSummary: null, photoUrl: null },
  { id: "d", firstName: "Damián", lastName: "Cuatro", vitalStatus: "LIVING" as const, birthSummary: null, photoUrl: null },
];

describe("grafo visual", () => {
  it("crea un solo nodo por persona y nodos family auxiliares", () => {
    const graph = buildVisualGraph({
      people,
      parentLinks: [
        { parentId: "a", childId: "c", role: "MOTHER" },
        { parentId: "b", childId: "c", role: "FATHER" },
        { parentId: "a", childId: "d", role: "MOTHER" },
        { parentId: "b", childId: "d", role: "FATHER" },
      ],
      partnerships: [
        {
          id: "p1",
          personAId: "a",
          personBId: "b",
          type: "MARRIAGE",
          status: "CURRENT",
        },
      ],
    });

    expect(graph.nodes.filter((n) => n.kind === "person")).toHaveLength(4);
    expect(graph.nodes.filter((n) => n.kind === "family")).toHaveLength(1);
    expect(graph.edges.some((e) => e.kind === "partnership")).toBe(true);
  });

  it("layout determinista entre ejecuciones", async () => {
    const input = {
      people,
      parentLinks: [
        { parentId: "a", childId: "c", role: "MOTHER" as const },
        { parentId: "b", childId: "c", role: "FATHER" as const },
      ],
      partnerships: [
        {
          id: "p1",
          personAId: "a",
          personBId: "b",
          type: "PARTNERSHIP" as const,
          status: "CURRENT" as const,
        },
      ],
    };
    const a = await computeFamilyLayout(input);
    const b = await computeFamilyLayout(input);
    expect(a.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }))).toEqual(
      b.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
    );
  });

  it("coloca parejas lado a lado sin solaparse con hijos", async () => {
    const result = await computeFamilyLayout({
      people: [
        { id: "gabriel", firstName: "Gabriel", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "mercedes", firstName: "Mercedes", lastName: "Sagües", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "esteban", firstName: "Esteban", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "martina", firstName: "Martina", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
      ],
      parentLinks: [
        { parentId: "gabriel", childId: "esteban", role: "FATHER" },
        { parentId: "gabriel", childId: "martina", role: "FATHER" },
      ],
      partnerships: [
        {
          id: "couple",
          personAId: "gabriel",
          personBId: "mercedes",
          type: "PARTNERSHIP",
          status: "CURRENT",
        },
      ],
    });

    const byId = new Map(result.nodes.map((n) => [n.id, n]));
    const gabriel = byId.get("person:gabriel")!;
    const mercedes = byId.get("person:mercedes")!;
    const esteban = byId.get("person:esteban")!;
    const martina = byId.get("person:martina")!;

    // Misma fila y separación horizontal mínima entre pareja
    expect(Math.abs(gabriel.y - mercedes.y)).toBeLessThan(1);
    expect(Math.abs(gabriel.x - mercedes.x)).toBeGreaterThanOrEqual(112);

    // La pareja queda junta; los hijos en otra banda o sin solaparse
    const persons = [gabriel, mercedes, esteban, martina];
    for (let i = 0; i < persons.length; i++) {
      for (let j = i + 1; j < persons.length; j++) {
        const a = persons[i]!;
        const b = persons[j]!;
        const sameBand = Math.abs(a.y - b.y) < 140 * 0.85;
        if (!sameBand) continue;
        expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(112);
      }
    }
  });

  it("fusiona hijos con links incompletos en un solo hub si los padres son pareja CURRENT", () => {
    const graph = buildVisualGraph({
      people: [
        { id: "patricia", firstName: "Patricia", lastName: "Asset", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "gabriel", firstName: "Gabriel", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "geronimo", firstName: "Geronimo", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "agustina", firstName: "Maria", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "martina", firstName: "Martina", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
      ],
      parentLinks: [
        { parentId: "patricia", childId: "geronimo", role: "MOTHER" },
        { parentId: "gabriel", childId: "geronimo", role: "FATHER" },
        // Hermanas solo con un progenitor linkeado
        { parentId: "gabriel", childId: "agustina", role: "FATHER" },
        { parentId: "gabriel", childId: "martina", role: "FATHER" },
      ],
      partnerships: [
        {
          id: "couple",
          personAId: "patricia",
          personBId: "gabriel",
          type: "PARTNERSHIP",
          status: "CURRENT",
        },
      ],
    });

    const families = graph.nodes.filter((n) => n.kind === "family");
    expect(families).toHaveLength(1);
    expect(families[0]!.childIds?.sort()).toEqual([
      "agustina",
      "geronimo",
      "martina",
    ]);
    expect(families[0]!.parentIds?.sort()).toEqual(["gabriel", "patricia"]);
  });

  it("coloca el hub de unión entre los progenitores y deja tronco hacia los hijos", async () => {
    const result = await computeFamilyLayout({
      people: [
        { id: "patricia", firstName: "Patricia", lastName: "Asset", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "gabriel", firstName: "Gabriel", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "geronimo", firstName: "Geronimo", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "mercedes", firstName: "Mercedes", lastName: "Paz", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "agustina", firstName: "Maria", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "martina", firstName: "Martina", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
      ],
      parentLinks: [
        { parentId: "patricia", childId: "geronimo", role: "MOTHER" },
        { parentId: "gabriel", childId: "geronimo", role: "FATHER" },
        { parentId: "patricia", childId: "agustina", role: "MOTHER" },
        { parentId: "gabriel", childId: "agustina", role: "FATHER" },
        { parentId: "patricia", childId: "martina", role: "MOTHER" },
        { parentId: "gabriel", childId: "martina", role: "FATHER" },
      ],
      partnerships: [
        {
          id: "couple",
          personAId: "geronimo",
          personBId: "mercedes",
          type: "PARTNERSHIP",
          status: "CURRENT",
        },
      ],
    });

    const family = result.nodes.find((n) => n.kind === "family")!;
    const patricia = result.nodes.find((n) => n.id === "person:patricia")!;
    const gabriel = result.nodes.find((n) => n.id === "person:gabriel")!;
    const geronimo = result.nodes.find((n) => n.id === "person:geronimo")!;
    const agustina = result.nodes.find((n) => n.id === "person:agustina")!;
    const martina = result.nodes.find((n) => n.id === "person:martina")!;

    const parentMid =
      (patricia.x + patricia.width / 2 + gabriel.x + gabriel.width / 2) / 2;
    const hubCenter = family.x + family.width / 2;
    const parentBottom = Math.max(
      patricia.y + patricia.height,
      gabriel.y + gabriel.height,
    );
    const childTop = Math.min(geronimo.y, agustina.y, martina.y);

    expect(result.nodes.filter((n) => n.kind === "family")).toHaveLength(1);
    expect(Math.abs(hubCenter - parentMid)).toBeLessThan(2);
    expect(family.y).toBeGreaterThan(parentBottom);
    expect(childTop).toBeGreaterThan(family.y + family.height + 40);
  });

  it("mantiene la pareja de un hijo como unidad al lado del ancla", async () => {
    const result = await computeFamilyLayout({
      people: [
        { id: "gabriel", firstName: "Gabriel", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "geronimo", firstName: "Geronimo", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "mercedes", firstName: "Mercedes", lastName: "Paz", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "martina", firstName: "Martina", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
        { id: "agustina", firstName: "Maria", lastName: "Boza", vitalStatus: "LIVING", birthSummary: null, photoUrl: null },
      ],
      parentLinks: [
        { parentId: "gabriel", childId: "geronimo", role: "FATHER" },
        { parentId: "gabriel", childId: "martina", role: "FATHER" },
        { parentId: "gabriel", childId: "agustina", role: "FATHER" },
      ],
      partnerships: [
        {
          id: "couple",
          personAId: "geronimo",
          personBId: "mercedes",
          type: "PARTNERSHIP",
          status: "CURRENT",
        },
      ],
    });

    const byId = new Map(result.nodes.map((n) => [n.id, n]));
    const geronimo = byId.get("person:geronimo")!;
    const mercedes = byId.get("person:mercedes")!;
    const martina = byId.get("person:martina")!;

    expect(Math.abs(geronimo.y - mercedes.y)).toBeLessThan(1);
    expect(mercedes.x).toBeGreaterThan(geronimo.x);
    expect(mercedes.x - geronimo.x).toBeGreaterThanOrEqual(112);
    // El siguiente hermano no se mete entre la pareja
    const between =
      martina.x > geronimo.x && martina.x < mercedes.x &&
      Math.abs(martina.y - geronimo.y) < 140 * 0.85;
    expect(between).toBe(false);
  });
});
