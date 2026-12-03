/**
 * Pruebas de integración sobre MySQL de pruebas.
 * Requiere DATABASE_URL apuntando a una base NO productiva.
 * Se omiten automáticamente si no hay conexión configurada.
 */
import { describe, expect, it } from "vitest";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("persistencia MySQL", () => {
  it("placeholder: ejecutar con DATABASE_URL de pruebas", async () => {
    const { prisma } = await import("@/lib/db/prisma");
    const rows = await prisma.$queryRaw`SELECT 1 AS ok`;
    expect(rows).toBeTruthy();
    await prisma.$disconnect();
  });
});

describe.skipIf(hasDb)("sin DATABASE_URL", () => {
  it("documenta que las pruebas de persistencia quedaron pendientes", () => {
    expect(hasDb).toBe(false);
  });
});
