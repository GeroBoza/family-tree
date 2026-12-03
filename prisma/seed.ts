/**
 * Seed local opcional y reproducible.
 * No se ejecuta en producción automáticamente.
 * Uso: npm run db:seed
 *
 * Idempotente por email del usuario demo: si ya existe, aborta sin sobrescribir.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { createId } from "../src/lib/id";

const prisma = new PrismaClient();

const DEMO_EMAIL = "demo@origenes.local";

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    console.log("El usuario demo ya existe. Seed abortado (no se sobrescriben datos).");
    return;
  }

  const userId = createId();
  const accountId = createId();
  const passwordHash = await hashPassword("Demo1234!");

  await prisma.user.create({
    data: {
      id: userId,
      name: "Usuario Demo",
      email: DEMO_EMAIL,
      emailVerified: true,
      accounts: {
        create: {
          id: accountId,
          accountId: userId,
          providerId: "credential",
          password: passwordHash,
        },
      },
    },
  });

  const treeId = createId();
  await prisma.familyTree.create({
    data: {
      id: treeId,
      name: "Familia Demo",
      description:
        "Tres generaciones con separación, viudez, familias ensambladas y fechas parciales.",
      members: {
        create: {
          id: createId(),
          userId,
          role: "OWNER",
        },
      },
    },
  });

  const id = {
    abuelo: createId(),
    abuela: createId(),
    tio: createId(),
    madre: createId(),
    padreBio: createId(),
    padreAdopt: createId(),
    madre2: createId(),
    exPareja: createId(),
    nuevaPareja: createId(),
    hijo1: createId(),
    hijo2: createId(),
    hijo3: createId(),
    hijoSoloMadre: createId(),
    desconectado: createId(),
    viudo: createId(),
    esposaFallecida: createId(),
    nuevaParejaViudo: createId(),
  };

  type P = {
    id: string;
    firstName: string;
    lastName: string;
    vitalStatus: "LIVING" | "DECEASED" | "UNKNOWN";
    birth: {
      precision: "DAY" | "MONTH" | "YEAR" | "UNKNOWN";
      certainty: "EXACT" | "APPROXIMATE" | "UNKNOWN";
      year: number | null;
      month: number | null;
      day: number | null;
    };
    death?: {
      precision: "DAY" | "MONTH" | "YEAR" | "UNKNOWN";
      certainty: "EXACT" | "APPROXIMATE" | "UNKNOWN";
      year: number | null;
      month: number | null;
      day: number | null;
    };
    biography?: string;
  };

  const people: P[] = [
    {
      id: id.abuelo,
      firstName: "Héctor",
      lastName: "Rivas",
      vitalStatus: "DECEASED",
      birth: { precision: "YEAR", certainty: "APPROXIMATE", year: 1938, month: null, day: null },
      death: { precision: "MONTH", certainty: "EXACT", year: 2015, month: 6, day: null },
      biography: "Abuelo paterno.",
    },
    {
      id: id.abuela,
      firstName: "Elena",
      lastName: "Rivas",
      vitalStatus: "DECEASED",
      birth: { precision: "DAY", certainty: "EXACT", year: 1940, month: 5, day: 12 },
      death: { precision: "DAY", certainty: "EXACT", year: 2018, month: 3, day: 2 },
    },
    {
      id: id.padreBio,
      firstName: "Martín",
      lastName: "Rivas",
      vitalStatus: "LIVING",
      birth: { precision: "MONTH", certainty: "EXACT", year: 1965, month: 9, day: null },
    },
    {
      id: id.madre,
      firstName: "Lucía",
      lastName: "Benítez",
      vitalStatus: "LIVING",
      birth: { precision: "DAY", certainty: "EXACT", year: 1968, month: 2, day: 20 },
      biography: "Separada de Martín; luego pareja de Nora.",
    },
    {
      id: id.exPareja,
      firstName: "Martín",
      lastName: "Rivas",
      vitalStatus: "LIVING",
      birth: { precision: "YEAR", certainty: "EXACT", year: 1965, month: null, day: null },
    },
    {
      id: id.padreAdopt,
      firstName: "Diego",
      lastName: "Sosa",
      vitalStatus: "LIVING",
      birth: { precision: "YEAR", certainty: "EXACT", year: 1962, month: null, day: null },
      biography: "Segundo vínculo de padre para un nieto (demo de hasta 2 FATHER).",
    },
    {
      id: id.madre2,
      firstName: "Clara",
      lastName: "Pérez",
      vitalStatus: "LIVING",
      birth: { precision: "UNKNOWN", certainty: "UNKNOWN", year: null, month: null, day: null },
      biography: "Segundo vínculo de madre.",
    },
    {
      id: id.nuevaPareja,
      firstName: "Nora",
      lastName: "Giménez",
      vitalStatus: "LIVING",
      birth: { precision: "YEAR", certainty: "APPROXIMATE", year: 1970, month: null, day: null },
    },
    {
      id: id.tio,
      firstName: "Pedro",
      lastName: "Rivas",
      vitalStatus: "LIVING",
      birth: { precision: "YEAR", certainty: "EXACT", year: 1963, month: null, day: null },
    },
    {
      id: id.hijo1,
      firstName: "Sofía",
      lastName: "Rivas",
      vitalStatus: "LIVING",
      birth: { precision: "DAY", certainty: "EXACT", year: 1995, month: 11, day: 8 },
      biography: "Hija de Lucía y Martín.",
    },
    {
      id: id.hijo2,
      firstName: "Tomás",
      lastName: "Rivas",
      vitalStatus: "LIVING",
      birth: { precision: "MONTH", certainty: "APPROXIMATE", year: 1998, month: 4, day: null },
      biography: "Hijo de Lucía y Martín; también vinculado a Diego y Clara (2 padres + 2 madres).",
    },
    {
      id: id.hijo3,
      firstName: "Valentina",
      lastName: "Giménez",
      vitalStatus: "LIVING",
      birth: { precision: "DAY", certainty: "EXACT", year: 2010, month: 7, day: 1 },
      biography: "Hija de Lucía y Nora (relación posterior).",
    },
    {
      id: id.hijoSoloMadre,
      firstName: "Ian",
      lastName: "Benítez",
      vitalStatus: "LIVING",
      birth: { precision: "YEAR", certainty: "EXACT", year: 2005, month: null, day: null },
      biography: "Solo progenitor conocido: Lucía.",
    },
    {
      id: id.viudo,
      firstName: "Roberto",
      lastName: "Acosta",
      vitalStatus: "LIVING",
      birth: { precision: "DAY", certainty: "EXACT", year: 1955, month: 1, day: 15 },
    },
    {
      id: id.esposaFallecida,
      firstName: "Marta",
      lastName: "Acosta",
      vitalStatus: "DECEASED",
      birth: { precision: "YEAR", certainty: "EXACT", year: 1957, month: null, day: null },
      death: { precision: "DAY", certainty: "EXACT", year: 2012, month: 10, day: 4 },
    },
    {
      id: id.nuevaParejaViudo,
      firstName: "Silvia",
      lastName: "Méndez",
      vitalStatus: "LIVING",
      birth: { precision: "YEAR", certainty: "APPROXIMATE", year: 1960, month: null, day: null },
      biography: "Nueva pareja de Roberto; sin hijos en común.",
    },
    {
      id: id.desconectado,
      firstName: "Vecino",
      lastName: "Sinlazos",
      vitalStatus: "UNKNOWN",
      birth: { precision: "UNKNOWN", certainty: "UNKNOWN", year: null, month: null, day: null },
      biography: "Persona desconectada para probar el layout.",
    },
  ];

  // Evitar duplicar Martín: usamos padreBio como la misma persona que exPareja
  const peopleFiltered = people.filter((p) => p.id !== id.exPareja);

  for (const p of peopleFiltered) {
    await prisma.person.create({
      data: {
        id: p.id,
        treeId,
        firstName: p.firstName,
        lastName: p.lastName,
        biography: p.biography ?? null,
        vitalStatus: p.vitalStatus,
        birthPrecision: p.birth.precision,
        birthCertainty: p.birth.certainty,
        birthYear: p.birth.year,
        birthMonth: p.birth.month,
        birthDay: p.birth.day,
        deathPrecision: p.death?.precision ?? null,
        deathCertainty: p.death?.certainty ?? null,
        deathYear: p.death?.year ?? null,
        deathMonth: p.death?.month ?? null,
        deathDay: p.death?.day ?? null,
      },
    });
  }

  const parents: Array<{ parentId: string; childId: string; role: "FATHER" | "MOTHER" }> = [
    { parentId: id.abuelo, childId: id.padreBio, role: "FATHER" },
    { parentId: id.abuela, childId: id.padreBio, role: "MOTHER" },
    { parentId: id.abuelo, childId: id.tio, role: "FATHER" },
    { parentId: id.abuela, childId: id.tio, role: "MOTHER" },
    { parentId: id.padreBio, childId: id.hijo1, role: "FATHER" },
    { parentId: id.madre, childId: id.hijo1, role: "MOTHER" },
    { parentId: id.padreBio, childId: id.hijo2, role: "FATHER" },
    { parentId: id.madre, childId: id.hijo2, role: "MOTHER" },
    { parentId: id.padreAdopt, childId: id.hijo2, role: "FATHER" },
    { parentId: id.madre2, childId: id.hijo2, role: "MOTHER" },
    { parentId: id.madre, childId: id.hijo3, role: "MOTHER" },
    { parentId: id.nuevaPareja, childId: id.hijo3, role: "MOTHER" },
    { parentId: id.madre, childId: id.hijoSoloMadre, role: "MOTHER" },
  ];

  for (const link of parents) {
    await prisma.parentChild.create({
      data: { id: createId(), treeId, ...link },
    });
  }

  const pair = (a: string, b: string) => (a < b ? { personAId: a, personBId: b } : { personAId: b, personBId: a });

  await prisma.partnership.createMany({
    data: [
      {
        id: createId(),
        treeId,
        ...pair(id.abuelo, id.abuela),
        type: "MARRIAGE",
        status: "ENDED_BY_DEATH",
        endYear: 2015,
        endMonth: 6,
      },
      {
        id: createId(),
        treeId,
        ...pair(id.padreBio, id.madre),
        type: "MARRIAGE",
        status: "SEPARATED",
        notes: "Separación; los hijos se conservan.",
      },
      {
        id: createId(),
        treeId,
        ...pair(id.madre, id.nuevaPareja),
        type: "PARTNERSHIP",
        status: "CURRENT",
      },
      {
        id: createId(),
        treeId,
        ...pair(id.viudo, id.esposaFallecida),
        type: "MARRIAGE",
        status: "ENDED_BY_DEATH",
        endYear: 2012,
        endMonth: 10,
        endDay: 4,
      },
      {
        id: createId(),
        treeId,
        ...pair(id.viudo, id.nuevaParejaViudo),
        type: "PARTNERSHIP",
        status: "CURRENT",
        notes: "Sin hijos en común.",
      },
    ],
  });

  console.log("Seed OK");
  console.log(`  Usuario: ${DEMO_EMAIL}`);
  console.log("  Contraseña: Demo1234!");
  console.log(`  Árbol: ${treeId}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
