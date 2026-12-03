import { describe, expect, it } from "vitest";
import {
  assertNoAncestryCycle,
  canonicalPartnerPair,
  validateNewParentChild,
  validateNewPartnership,
  validateParentGraph,
  wouldCreateAncestryCycle,
} from "@/lib/domain/family/rules";
import { FamilyRuleError } from "@/lib/domain/family/types";

describe("parejas canónicas", () => {
  it("ordena ids para evitar duplicados simétricos", () => {
    expect(canonicalPartnerPair("b", "a")).toEqual({
      personAId: "a",
      personBId: "b",
    });
    expect(canonicalPartnerPair("a", "b")).toEqual({
      personAId: "a",
      personBId: "b",
    });
  });

  it("rechaza autopareja", () => {
    expect(() => canonicalPartnerPair("a", "a")).toThrow(FamilyRuleError);
  });

  it("rechaza pareja duplicada simétrica", () => {
    const existing = [
      {
        personAId: "a",
        personBId: "b",
        type: "MARRIAGE" as const,
        status: "CURRENT" as const,
      },
    ];
    expect(() => validateNewPartnership(existing, "b", "a")).toThrow(
      /Ya existe/,
    );
  });
});

describe("límites de progenitores", () => {
  it("permite hasta dos FATHER y dos MOTHER", () => {
    const links = [
      { parentId: "f1", childId: "c", role: "FATHER" as const },
      { parentId: "f2", childId: "c", role: "FATHER" as const },
      { parentId: "m1", childId: "c", role: "MOTHER" as const },
    ];
    expect(() =>
      validateNewParentChild(links, "m2", "c", "MOTHER"),
    ).not.toThrow();
    expect(() =>
      validateNewParentChild(links, "f3", "c", "FATHER"),
    ).toThrow(/dos vínculos de padre/);
  });

  it("rechaza duplicado progenitor-hijo", () => {
    const links = [
      { parentId: "p", childId: "c", role: "FATHER" as const },
    ];
    expect(() => validateNewParentChild(links, "p", "c", "MOTHER")).toThrow(
      /ya existe/i,
    );
  });

  it("rechaza autoparentesco", () => {
    expect(() => validateNewParentChild([], "x", "x", "FATHER")).toThrow(
      FamilyRuleError,
    );
  });
});

describe("ciclos de ascendencia", () => {
  it("detecta ciclo directo", () => {
    const links = [
      { parentId: "a", childId: "b", role: "FATHER" as const },
    ];
    expect(wouldCreateAncestryCycle(links, "b", "a")).toBe(true);
    expect(() => assertNoAncestryCycle(links, "b", "a")).toThrow(/ciclo/);
  });

  it("detecta ciclo indirecto", () => {
    const links = [
      { parentId: "a", childId: "b", role: "FATHER" as const },
      { parentId: "b", childId: "c", role: "MOTHER" as const },
    ];
    expect(wouldCreateAncestryCycle(links, "c", "a")).toBe(true);
  });

  it("permite grafo válido multi-generacional", () => {
    const links = [
      { parentId: "abuelo", childId: "padre", role: "FATHER" as const },
      { parentId: "padre", childId: "hijo", role: "FATHER" as const },
      { parentId: "madre", childId: "hijo", role: "MOTHER" as const },
    ];
    expect(() => validateParentGraph(links)).not.toThrow();
  });
});

describe("familias ensambladas", () => {
  it("no inventa filiación al agregar pareja", () => {
    // Las reglas de pareja son independientes del grafo de filiación
    const partnerships = validateNewPartnership([], "madre", "nueva");
    expect(partnerships).toEqual({ personAId: "madre", personBId: "nueva" });
    // Los hijos existentes no se asocian automáticamente: no hay API que lo haga
  });
});
