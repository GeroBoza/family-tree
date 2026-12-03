import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import { BadRequestError } from "@/lib/api/errors";
import {
  EXPORT_FORMAT_VERSION,
  treeBackupSchema,
  type TreeBackup,
} from "@/lib/domain/export/schema";
import {
  validateParentGraph,
  validatePartnershipGraph,
  canonicalPartnerPair,
} from "@/lib/domain/family/rules";
import { personBirthDate, personDeathDate } from "@/lib/domain/dates/person-dates";
import { emptyUnknownDate } from "@/lib/domain/dates/validate";

export async function exportTreeBackup(treeId: string): Promise<TreeBackup> {
  const tree = await prisma.familyTree.findUnique({
    where: { id: treeId },
    include: {
      people: true,
      parentLinks: true,
      partnerships: true,
    },
  });
  if (!tree) throw new BadRequestError("Árbol no encontrado.");

  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    tree: {
      name: tree.name,
      description: tree.description,
    },
    people: tree.people
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((p) => {
        const birth = personBirthDate(p);
        const death = personDeathDate(p);
        return {
          id: p.id,
          firstName: p.firstName,
          lastName: p.lastName,
          biography: p.biography,
          vitalStatus: p.vitalStatus,
          birth,
          death: p.vitalStatus === "DECEASED" ? (death ?? emptyUnknownDate()) : null,
          hadPhoto: Boolean(p.photoObjectKey),
        };
      }),
    parentLinks: tree.parentLinks
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((l) => ({
        parentId: l.parentId,
        childId: l.childId,
        role: l.role,
      })),
    partnerships: tree.partnerships
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((p) => ({
        personAId: p.personAId,
        personBId: p.personBId,
        type: p.type,
        status: p.status,
        startYear: p.startYear,
        startMonth: p.startMonth,
        startDay: p.startDay,
        endYear: p.endYear,
        endMonth: p.endMonth,
        endDay: p.endDay,
        notes: p.notes,
      })),
  };
}

export async function importTreeBackup(
  userId: string,
  raw: unknown,
): Promise<{ treeId: string }> {
  const parsed = treeBackupSchema.parse(raw);

  const personIds = new Set(parsed.people.map((p) => p.id));
  if (personIds.size !== parsed.people.length) {
    throw new BadRequestError("Hay identificadores de persona duplicados.");
  }

  for (const link of parsed.parentLinks) {
    if (!personIds.has(link.parentId) || !personIds.has(link.childId)) {
      throw new BadRequestError("Referencia de parentesco inválida.");
    }
  }
  for (const p of parsed.partnerships) {
    if (!personIds.has(p.personAId) || !personIds.has(p.personBId)) {
      throw new BadRequestError("Referencia de pareja inválida.");
    }
  }

  validateParentGraph(parsed.parentLinks);
  validatePartnershipGraph(
    parsed.partnerships.map((p) => {
      const pair = canonicalPartnerPair(p.personAId, p.personBId);
      return { ...p, ...pair };
    }),
  );

  const idMap = new Map<string, string>();
  for (const p of parsed.people) {
    idMap.set(p.id, createId());
  }

  return prisma.$transaction(async (tx) => {
    const tree = await tx.familyTree.create({
      data: {
        id: createId(),
        name: parsed.tree.name,
        description: parsed.tree.description ?? null,
      },
    });

    await tx.treeMember.create({
      data: {
        id: createId(),
        treeId: tree.id,
        userId,
        role: "OWNER",
      },
    });

    for (const p of parsed.people) {
      const death =
        p.vitalStatus === "DECEASED"
          ? (p.death ?? emptyUnknownDate())
          : null;
      await tx.person.create({
        data: {
          id: idMap.get(p.id)!,
          treeId: tree.id,
          firstName: p.firstName,
          lastName: p.lastName,
          biography: p.biography ?? null,
          vitalStatus: p.vitalStatus,
          birthPrecision: p.birth.precision,
          birthCertainty: p.birth.certainty,
          birthYear: p.birth.year,
          birthMonth: p.birth.month,
          birthDay: p.birth.day,
          deathPrecision: death?.precision ?? null,
          deathCertainty: death?.certainty ?? null,
          deathYear: death?.year ?? null,
          deathMonth: death?.month ?? null,
          deathDay: death?.day ?? null,
          // Nunca reutilizar claves S3 del JSON
          photoObjectKey: null,
        },
      });
    }

    for (const link of parsed.parentLinks) {
      await tx.parentChild.create({
        data: {
          id: createId(),
          treeId: tree.id,
          parentId: idMap.get(link.parentId)!,
          childId: idMap.get(link.childId)!,
          role: link.role,
        },
      });
    }

    for (const p of parsed.partnerships) {
      const a = idMap.get(p.personAId)!;
      const b = idMap.get(p.personBId)!;
      const pair = canonicalPartnerPair(a, b);
      await tx.partnership.create({
        data: {
          id: createId(),
          treeId: tree.id,
          personAId: pair.personAId,
          personBId: pair.personBId,
          type: p.type,
          status: p.status,
          startYear: p.startYear ?? null,
          startMonth: p.startMonth ?? null,
          startDay: p.startDay ?? null,
          endYear: p.endYear ?? null,
          endMonth: p.endMonth ?? null,
          endDay: p.endDay ?? null,
          notes: p.notes ?? null,
        },
      });
    }

    return { treeId: tree.id };
  });
}
