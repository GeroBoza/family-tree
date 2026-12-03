import { z } from "zod";

export const dateChoiceSchema = z.object({
  choice: z.enum(["EXACT", "APPROXIMATE", "UNKNOWN"]),
  year: z.number().int().min(1).max(9999).nullable().optional(),
  month: z.number().int().min(1).max(12).nullable().optional(),
  day: z.number().int().min(1).max(31).nullable().optional(),
});

export const personWriteSchema = z.object({
  firstName: z.string().min(1).max(120),
  lastName: z.string().min(1).max(120),
  biography: z.string().max(20000).nullable().optional(),
  vitalStatus: z.enum(["LIVING", "DECEASED", "UNKNOWN"]),
  birth: dateChoiceSchema,
  death: dateChoiceSchema.nullable().optional(),
  endCurrentPartnershipsOnDeath: z.boolean().optional(),
  expectedVersion: z.number().int().positive(),
});

export const treeCreateSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(5000).nullable().optional(),
});

export const treeUpdateSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  description: z.string().max(5000).nullable().optional(),
});
