import type { ParentRole, PartnershipStatus, PartnershipType, Prisma, VitalStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import { BadRequestError, NotFoundError } from "@/lib/api/errors";
import { bumpTreeVersion, lockTreeRow } from "./concurrency";
import { validateNewParentChild, validateNewPartnership, canonicalPartnerPair } from "@/lib/domain/family/rules";
import { resolvePersonDates, type PersonDateInput } from "@/lib/domain/dates/person-dates";
import { cleanupOrphanPhoto } from "@/lib/services/photo-cleanup";

export type PersonWriteInput = {
  firstName: string;
  lastName: string;
  biography?: string | null;
  vitalStatus: VitalStatus;
  birth: PersonDateInput;
  death?: PersonDateInput | null;
  endCurrentPartnershipsOnDeath?: boolean;
};

function mapPersonData(input: PersonWriteInput) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) {
    throw new BadRequestError("Nombre y apellido son obligatorios.");
  }
  const dates = resolvePersonDates({
    vitalStatus: input.vitalStatus,
    birth: input.birth,
    death: input.death,
  });
  return {
    firstName,
    lastName,
    biography: input.biography?.trim() || null,
    vitalStatus: input.vitalStatus,
    ...dates,
  };
}

async function loadLinks(tx: Prisma.TransactionClient, treeId: string) {
  const [parentLinks, partnerships] = await Promise.all([
    tx.parentChild.findMany({ where: { treeId } }),
    tx.partnership.findMany({ where: { treeId } }),
  ]);
  return { parentLinks, partnerships };
}

export async function createPerson(
  treeId: string,
  expectedVersion: number,
  input: PersonWriteInput,
) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, treeId);
    const data = mapPersonData(input);
    const person = await tx.person.create({
      data: { id: createId(), treeId, ...data },
    });

    if (
      input.vitalStatus === "DECEASED" &&
      input.endCurrentPartnershipsOnDeath
    ) {
      await endPartnershipsForDeceased(tx, treeId, person.id, data);
    }

    const version = await bumpTreeVersion(tx, treeId, expectedVersion);
    return { person, contentVersion: version };
  });
}

export async function updatePerson(
  treeId: string,
  personId: string,
  expectedVersion: number,
  input: PersonWriteInput,
) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, treeId);
    const existing = await tx.person.findFirst({
      where: { id: personId, treeId },
    });
    if (!existing) throw new NotFoundError("Persona no encontrada.");

    const data = mapPersonData(input);
    const person = await tx.person.update({
      where: { id: personId },
      data,
    });

    if (
      input.vitalStatus === "DECEASED" &&
      existing.vitalStatus !== "DECEASED" &&
      input.endCurrentPartnershipsOnDeath
    ) {
      await endPartnershipsForDeceased(tx, treeId, personId, data);
    }

    const version = await bumpTreeVersion(tx, treeId, expectedVersion);
    return { person, contentVersion: version };
  });
}

async function endPartnershipsForDeceased(
  tx: Prisma.TransactionClient,
  treeId: string,
  personId: string,
  deathData: { deathPrecision: string | null; deathYear: number | null; deathMonth: number | null; deathDay: number | null },
) {
  const exactDeath =
    deathData.deathPrecision === "DAY" &&
    deathData.deathYear != null &&
    deathData.deathMonth != null &&
    deathData.deathDay != null;

  await tx.partnership.updateMany({
    where: {
      treeId,
      status: "CURRENT",
      OR: [{ personAId: personId }, { personBId: personId }],
    },
    data: {
      status: "ENDED_BY_DEATH",
      ...(exactDeath
        ? {
            endYear: deathData.deathYear,
            endMonth: deathData.deathMonth,
            endDay: deathData.deathDay,
          }
        : {}),
    },
  });
}

export async function deletePerson(
  treeId: string,
  personId: string,
  expectedVersion: number,
) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, treeId);
    const person = await tx.person.findFirst({ where: { id: personId, treeId } });
    if (!person) throw new NotFoundError("Persona no encontrada.");

    const photoKey = person.photoObjectKey;
    await tx.person.delete({ where: { id: personId } });
    const version = await bumpTreeVersion(tx, treeId, expectedVersion);

    return { contentVersion: version, photoKey };
  }).then(async (result) => {
    const photoCleanup = await cleanupOrphanPhoto(result.photoKey);
    return {
      contentVersion: result.contentVersion,
      photoDeleted: photoCleanup.deleted,
      photoCleanupReason: photoCleanup.reason,
    };
  });
}

export async function addParentChild(input: {
  treeId: string;
  expectedVersion: number;
  parentId: string;
  childId: string;
  role: ParentRole;
}) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);
    const { parentLinks } = await loadLinks(tx, input.treeId);

    const people = await tx.person.findMany({
      where: {
        treeId: input.treeId,
        id: { in: [input.parentId, input.childId] },
      },
      select: { id: true },
    });
    if (people.length !== 2) {
      throw new BadRequestError("Ambas personas deben pertenecer al mismo árbol.");
    }

    validateNewParentChild(
      parentLinks.map((l) => ({
        parentId: l.parentId,
        childId: l.childId,
        role: l.role,
      })),
      input.parentId,
      input.childId,
      input.role,
    );

    const link = await tx.parentChild.create({
      data: {
        id: createId(),
        treeId: input.treeId,
        parentId: input.parentId,
        childId: input.childId,
        role: input.role,
      },
    });
    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);
    return { link, contentVersion: version };
  });
}

export async function removeParentChild(input: {
  treeId: string;
  expectedVersion: number;
  linkId: string;
}) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);
    const link = await tx.parentChild.findFirst({
      where: { id: input.linkId, treeId: input.treeId },
    });
    if (!link) throw new NotFoundError("Relación no encontrada.");
    await tx.parentChild.delete({ where: { id: link.id } });
    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);
    return { contentVersion: version };
  });
}

export async function addPartnership(input: {
  treeId: string;
  expectedVersion: number;
  personId1: string;
  personId2: string;
  type: PartnershipType;
  status?: PartnershipStatus;
  notes?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);
    const { partnerships } = await loadLinks(tx, input.treeId);

    const people = await tx.person.findMany({
      where: {
        treeId: input.treeId,
        id: { in: [input.personId1, input.personId2] },
      },
      select: { id: true },
    });
    if (people.length !== 2) {
      throw new BadRequestError("Ambas personas deben pertenecer al mismo árbol.");
    }

    const pair = validateNewPartnership(
      partnerships.map((p) => ({
        personAId: p.personAId,
        personBId: p.personBId,
        type: p.type,
        status: p.status,
      })),
      input.personId1,
      input.personId2,
    );

    const partnership = await tx.partnership.create({
      data: {
        id: createId(),
        treeId: input.treeId,
        personAId: pair.personAId,
        personBId: pair.personBId,
        type: input.type,
        status: input.status ?? "CURRENT",
        notes: input.notes?.trim() || null,
      },
    });
    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);
    return { partnership, contentVersion: version };
  });
}

export async function updatePartnership(input: {
  treeId: string;
  expectedVersion: number;
  partnershipId: string;
  type?: PartnershipType;
  status?: PartnershipStatus;
  notes?: string | null;
  endYear?: number | null;
  endMonth?: number | null;
  endDay?: number | null;
}) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);
    const existing = await tx.partnership.findFirst({
      where: { id: input.partnershipId, treeId: input.treeId },
    });
    if (!existing) throw new NotFoundError("Pareja no encontrada.");

    const partnership = await tx.partnership.update({
      where: { id: existing.id },
      data: {
        type: input.type,
        status: input.status,
        notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
        endYear: input.endYear,
        endMonth: input.endMonth,
        endDay: input.endDay,
      },
    });
    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);
    return { partnership, contentVersion: version };
  });
}

export async function removePartnership(input: {
  treeId: string;
  expectedVersion: number;
  partnershipId: string;
}) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);
    const existing = await tx.partnership.findFirst({
      where: { id: input.partnershipId, treeId: input.treeId },
    });
    if (!existing) throw new NotFoundError("Pareja no encontrada.");
    await tx.partnership.delete({ where: { id: existing.id } });
    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);
    return { contentVersion: version };
  });
}

/** Crea persona + relación en una sola transacción. */
export async function createPersonWithRelation(input: {
  treeId: string;
  expectedVersion: number;
  person: PersonWriteInput;
  relation:
    | { kind: "parent"; ofPersonId: string; role: ParentRole }
    | { kind: "child"; ofPersonId: string; role: ParentRole; additionalParentIds?: Array<{ id: string; role: ParentRole }> }
    | { kind: "partner"; ofPersonId: string; type: PartnershipType };
}) {
  return prisma.$transaction(async (tx) => {
    await lockTreeRow(tx, input.treeId);
    const data = mapPersonData(input.person);
    const person = await tx.person.create({
      data: { id: createId(), treeId: input.treeId, ...data },
    });

    const { parentLinks, partnerships } = await loadLinks(tx, input.treeId);

    if (input.relation.kind === "parent") {
      validateNewParentChild(
        parentLinks,
        person.id,
        input.relation.ofPersonId,
        input.relation.role,
      );
      await tx.parentChild.create({
        data: {
          id: createId(),
          treeId: input.treeId,
          parentId: person.id,
          childId: input.relation.ofPersonId,
          role: input.relation.role,
        },
      });
    } else if (input.relation.kind === "child") {
      const parents: Array<{ id: string; role: ParentRole }> = [
        { id: input.relation.ofPersonId, role: input.relation.role },
        ...(input.relation.additionalParentIds ?? []),
      ];
      // Sin preselección silenciosa de pareja: solo los explícitos
      let accepted = parentLinks.map((l) => ({
        parentId: l.parentId,
        childId: l.childId,
        role: l.role,
      }));
      for (const p of parents) {
        validateNewParentChild(accepted, p.id, person.id, p.role);
        await tx.parentChild.create({
          data: {
            id: createId(),
            treeId: input.treeId,
            parentId: p.id,
            childId: person.id,
            role: p.role,
          },
        });
        accepted = [
          ...accepted,
          { parentId: p.id, childId: person.id, role: p.role },
        ];
      }
    } else {
      const pair = validateNewPartnership(
        partnerships,
        person.id,
        input.relation.ofPersonId,
      );
      await tx.partnership.create({
        data: {
          id: createId(),
          treeId: input.treeId,
          personAId: pair.personAId,
          personBId: pair.personBId,
          type: input.relation.type,
          status: "CURRENT",
        },
      });
    }

    if (
      input.person.vitalStatus === "DECEASED" &&
      input.person.endCurrentPartnershipsOnDeath
    ) {
      await endPartnershipsForDeceased(tx, input.treeId, person.id, data);
    }

    const version = await bumpTreeVersion(tx, input.treeId, input.expectedVersion);
    return { person, contentVersion: version };
  });
}

export { canonicalPartnerPair };
