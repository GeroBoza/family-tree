import { z } from "zod";

export const EXPORT_FORMAT_VERSION = 1 as const;

const dateFields = z.object({
  precision: z.enum(["DAY", "MONTH", "YEAR", "UNKNOWN"]),
  certainty: z.enum(["EXACT", "APPROXIMATE", "UNKNOWN"]),
  year: z.number().int().min(1).max(9999).nullable(),
  month: z.number().int().min(1).max(12).nullable(),
  day: z.number().int().min(1).max(31).nullable(),
});

export const treeBackupSchema = z.object({
  formatVersion: z.literal(EXPORT_FORMAT_VERSION),
  exportedAt: z.string(),
  tree: z.object({
    name: z.string().min(1).max(160),
    description: z.string().max(5000).nullable().optional(),
  }),
  people: z.array(
    z.object({
      id: z.string().min(1),
      firstName: z.string().min(1).max(120),
      lastName: z.string().min(1).max(120),
      biography: z.string().max(20000).nullable().optional(),
      vitalStatus: z.enum(["LIVING", "DECEASED", "UNKNOWN"]),
      birth: dateFields,
      death: dateFields.nullable().optional(),
      // Las fotos no se exportan como binarios; se ignora cualquier clave ajena
      hadPhoto: z.boolean().optional(),
    }),
  ),
  parentLinks: z.array(
    z.object({
      parentId: z.string().min(1),
      childId: z.string().min(1),
      role: z.enum(["FATHER", "MOTHER"]),
    }),
  ),
  partnerships: z.array(
    z.object({
      personAId: z.string().min(1),
      personBId: z.string().min(1),
      type: z.enum(["PARTNERSHIP", "MARRIAGE"]),
      status: z.enum(["CURRENT", "SEPARATED", "DIVORCED", "ENDED_BY_DEATH"]),
      startYear: z.number().int().nullable().optional(),
      startMonth: z.number().int().nullable().optional(),
      startDay: z.number().int().nullable().optional(),
      endYear: z.number().int().nullable().optional(),
      endMonth: z.number().int().nullable().optional(),
      endDay: z.number().int().nullable().optional(),
      notes: z.string().max(5000).nullable().optional(),
    }),
  ),
});

export type TreeBackup = z.infer<typeof treeBackupSchema>;
