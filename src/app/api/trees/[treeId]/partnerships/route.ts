import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import {
  addPartnership,
  removePartnership,
  updatePartnership,
} from "@/lib/services/people";

type Ctx = { params: Promise<{ treeId: string }> };

export async function POST(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = z
      .object({
        expectedVersion: z.number().int().positive(),
        personId1: z.string().min(1),
        personId2: z.string().min(1),
        type: z.enum(["PARTNERSHIP", "MARRIAGE"]),
        status: z
          .enum(["CURRENT", "SEPARATED", "DIVORCED", "ENDED_BY_DEATH"])
          .optional(),
        notes: z.string().max(5000).nullable().optional(),
      })
      .parse(await request.json());
    const result = await addPartnership({ treeId, ...body });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = z
      .object({
        expectedVersion: z.number().int().positive(),
        partnershipId: z.string().min(1),
        type: z.enum(["PARTNERSHIP", "MARRIAGE"]).optional(),
        status: z
          .enum(["CURRENT", "SEPARATED", "DIVORCED", "ENDED_BY_DEATH"])
          .optional(),
        notes: z.string().max(5000).nullable().optional(),
        endYear: z.number().int().nullable().optional(),
        endMonth: z.number().int().nullable().optional(),
        endDay: z.number().int().nullable().optional(),
      })
      .parse(await request.json());
    const result = await updatePartnership({ treeId, ...body });
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = z
      .object({
        expectedVersion: z.number().int().positive(),
        partnershipId: z.string().min(1),
      })
      .parse(await request.json());
    const result = await removePartnership({ treeId, ...body });
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
