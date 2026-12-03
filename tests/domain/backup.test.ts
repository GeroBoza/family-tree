import { describe, expect, it } from "vitest";
import { treeBackupSchema, EXPORT_FORMAT_VERSION } from "@/lib/domain/export/schema";
import { validateParentGraph } from "@/lib/domain/family/rules";

describe("importación JSON", () => {
  it("rechaza formato inválido", () => {
    expect(() =>
      treeBackupSchema.parse({ formatVersion: 999, people: [] }),
    ).toThrow();
  });

  it("valida ciclo antes de escribir (simulado)", () => {
    expect(() =>
      validateParentGraph([
        { parentId: "a", childId: "b", role: "FATHER" },
        { parentId: "b", childId: "a", role: "MOTHER" },
      ]),
    ).toThrow(/ciclo/);
  });

  it("acepta respaldo mínimo válido", () => {
    const parsed = treeBackupSchema.parse({
      formatVersion: EXPORT_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      tree: { name: "Prueba", description: null },
      people: [
        {
          id: "1",
          firstName: "Ana",
          lastName: "Test",
          vitalStatus: "LIVING",
          birth: {
            precision: "UNKNOWN",
            certainty: "UNKNOWN",
            year: null,
            month: null,
            day: null,
          },
        },
      ],
      parentLinks: [],
      partnerships: [],
    });
    expect(parsed.people).toHaveLength(1);
  });
});
